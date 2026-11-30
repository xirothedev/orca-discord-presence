import {
  isPlaceholderClientId,
  parseConfig,
  serializeList,
  type PluginConfig,
} from "./config.js";
import { DiscordIpcClient } from "./discord-ipc.js";
import {
  readGlobalPresence,
  type GlobalPresenceSnapshot,
} from "./global-adapter.js";
import { agentIdentity, type PresenceAgent } from "./global-presence.js";
import {
  readOrcaSnapshot,
  workspaceKey,
  type AgentObservation,
  type OrcaHost,
} from "./orca-adapter.js";
import {
  buildPresence,
  emptySnapshot,
  resolveSessionStart,
  type WorkspaceSnapshot,
} from "./presence-builder.js";
import {
  reconcileWorkingIntervals,
  summarizeHistory,
} from "./presence-history.js";
import { mergeGlobalPresence } from "./presence-snapshot.js";
import type { PresencePreviewPayload } from "./presence-preview.js";
import { buildPreview, emptyPreview } from "./runtime-preview.js";
import { buildStatusBarState } from "./runtime-status.js";
import {
  persistHistory,
  readHistory,
  readRuntimeConfig,
  readSession,
  writeSession,
  type HistoryRecord,
  type SessionRecord,
} from "./runtime-storage.js";

/**
 * Worker entry. Orca calls the default export, not a named activate export.
 * A status bar item keeps this worker running while the plugin is enabled;
 * without one, Orca may stop the worker between events and drop the IPC socket.
 */

interface OrcaWorker extends OrcaHost {
  commands: {
    register(
      id: string,
      handler: () => Promise<string> | string,
    ): { dispose(): void };
  };
  events: {
    on(event: string, handler: (payload: unknown) => void): { dispose(): void };
  };
  panels?: {
    handle(
      name: string,
      handler: (input: unknown) => Promise<unknown> | unknown,
    ): { dispose(): void };
    post(event: string, payload: unknown): void;
  };
}

const PREVIEW_EVENT = "presence.changed";
const PREVIEW_REQUEST = "presence.preview";
const REFRESH_MS = 15_000;

let runtime: Runtime | undefined;

export default async function activate(orca: OrcaWorker): Promise<void> {
  runtime = new Runtime(orca);
  await runtime.start();
}

export async function deactivate(): Promise<void> {
  const current = runtime;
  runtime = undefined;
  await current?.stop();
}

class Runtime {
  private readonly client: DiscordIpcClient;
  private readonly disposers: { dispose(): void }[] = [];
  private config: PluginConfig = parseConfig(undefined);
  private agents = new Map<string, AgentObservation>();
  private snapshot: WorkspaceSnapshot | undefined;
  private global: GlobalPresenceSnapshot | undefined;
  private history: HistoryRecord = { intervals: [] };
  private preview: PresencePreviewPayload | undefined;
  private statusMode: "on" | "off" | "idle" = "off";
  private session: SessionRecord | undefined;
  private lastActivityAt = Date.now();
  private refreshTimer: NodeJS.Timeout | undefined;
  private chain: Promise<void> = Promise.resolve();
  private stopped = false;

  constructor(private readonly orca: OrcaWorker) {
    this.client = new DiscordIpcClient({
      clientId: this.config.clientId,
      log: (message) => this.orca.log(message),
    });
    this.disposers.push({
      dispose: this.client.onStateChange(() => {
        void this.updateStatusBar().catch((error: unknown) => {
          this.orca.log(error instanceof Error ? error.message : String(error));
        });
        this.postPreview();
      }),
    });
  }

  async start(): Promise<void> {
    this.disposers.push(
      this.orca.commands.register("discordRpc.toggle", () =>
        this.toggleEnabled(),
      ),
      this.orca.commands.register("discordRpc.reconnect", () =>
        this.reconnect(),
      ),
      this.orca.commands.register("discordRpc.toggleWorkspacePrivacy", () =>
        this.togglePrivacy(),
      ),
      this.orca.events.on("workspace.changed", () => {
        this.lastActivityAt = Date.now();
        this.scheduleRefresh();
      }),
      this.orca.events.on("workspace.created", () => this.scheduleRefresh()),
      this.orca.events.on("workspace.removed", () => this.scheduleRefresh()),
      this.orca.events.on("agent.status.changed", (payload) => {
        this.observeAgent(payload);
        this.scheduleRefresh();
      }),
    );
    this.registerPanelHandlers();
    this.refreshTimer = setInterval(() => this.scheduleRefresh(), REFRESH_MS);
    this.refreshTimer.unref?.();
    this.session = await readSession(this.orca);
    this.history = await readHistory(this.orca);
    await this.refresh();
    if (this.config.enabled && !isPlaceholderClientId(this.config.clientId))
      this.client.start();
    else if (isPlaceholderClientId(this.config.clientId)) {
      this.orca.log(
        "Set a Discord Client ID in Orca Discord RPC settings before presence can connect.",
      );
    }
    await this.updateStatusBar();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    for (const disposer of this.disposers) disposer.dispose();
    await this.client.clearAndClose();
  }

  private registerPanelHandlers(): void {
    const panels = this.orca.panels;
    if (!panels?.handle) return;
    this.disposers.push(
      panels.handle(PREVIEW_REQUEST, () => this.currentPreview()),
      panels.handle("presence.reconnect", () => this.reconnect()),
      panels.handle("presence.toggle", () => this.toggleEnabled()),
    );
  }

  private scheduleRefresh(): void {
    this.chain = this.chain
      .then(() => this.refresh())
      .catch((error: unknown) => {
        this.orca.log(error instanceof Error ? error.message : String(error));
      });
  }

  private async refresh(): Promise<void> {
    if (this.stopped) return;
    this.config = await readRuntimeConfig(this.orca, this.config);
    this.client.setClientId(this.config.clientId);
    const global = await readGlobalPresence(this.orca);
    this.global = global;
    const now = Date.now();
    // Global working Agents keep the shipped card alive even without a focus event.
    if (global.presence.counts.working > 0) this.lastActivityAt = now;
    if (!this.config.enabled || isPlaceholderClientId(this.config.clientId)) {
      this.client.setActivity(null);
      this.statusMode = "off";
      const history = this.summarizeGlobal(global, now);
      const snapshot = mergeGlobalPresence(
        emptySnapshot(),
        global.presence,
        history,
        this.config,
      );
      this.preview = buildPreview({
        config: this.config,
        global,
        snapshot,
        connection: this.client.getConnectionState(),
        activity: null,
        suppressed: true,
        reason: "disabled",
      });
      await this.updateStatusBar();
      this.postPreview();
      return;
    }
    this.client.start();
    this.observeWorkingIntervals(global.presence.agents, now);
    await persistHistory(this.orca, this.history);
    const focusedAgents = await this.listAgents();
    const base = await readOrcaSnapshot(this.orca, focusedAgents);
    const history = this.summarizeGlobal(global, now);
    const snapshot = mergeGlobalPresence(
      base,
      global.presence,
      history,
      this.config,
    );
    this.snapshot = snapshot;
    const key = workspaceKey(snapshot);
    const startedAt = resolveSessionStart({
      previousStartedAtMs: this.session?.startedAt ?? null,
      previousWorkspaceKey: this.session?.workspaceKey ?? null,
      workspaceKey: key,
      nowMs: now,
      resetOnWorkspaceChange: this.config.resetTimestampOnWorkspaceChange,
    });
    if (
      !this.session ||
      this.session.startedAt !== startedAt ||
      this.session.workspaceKey !== key
    ) {
      this.session = { startedAt, workspaceKey: key };
      await writeSession(this.orca, this.session);
    }
    const built = buildPresence({
      config: this.config,
      snapshot,
      nowMs: now,
      sessionStartedAtMs: startedAt,
      lastActivityAtMs: this.lastActivityAt,
    });
    this.client.setActivity(built.activity);
    this.statusMode = built.suppressed ? "off" : built.idle ? "idle" : "on";
    this.preview = buildPreview({
      config: this.config,
      global,
      snapshot,
      connection: this.client.getConnectionState(),
      activity: built.activity,
      suppressed: built.suppressed,
      reason: built.reason,
    });
    await this.updateStatusBar();
    this.postPreview();
  }

  private summarizeGlobal(global: GlobalPresenceSnapshot, now: number) {
    return summarizeHistory({
      period: this.config.reportingPeriod,
      customDays: this.config.customDays,
      nowMs: now,
      sessionStartedAtMs: this.session?.startedAt ?? now,
      intervals: this.history.intervals,
      sessions: global.sessions,
      sessionsAvailable: global.sessionsAvailable,
      sessionsTruncated: global.sessionsTruncated,
    });
  }

  private currentPreview(): PresencePreviewPayload {
    return (
      this.preview ??
      emptyPreview(this.config, this.client.getConnectionState())
    );
  }

  private postPreview(): void {
    this.orca.panels?.post?.(PREVIEW_EVENT, this.currentPreview());
  }

  private async toggleEnabled(): Promise<string> {
    const next = !this.config.enabled;
    await this.orca.host.call("settings.set", { key: "enabled", value: next });
    this.config = { ...this.config, enabled: next };
    this.scheduleRefresh();
    return next ? "Discord RPC enabled." : "Discord RPC disabled.";
  }

  private reconnect(): string {
    this.client.reconnect();
    this.scheduleRefresh();
    return "Discord RPC reconnecting.";
  }

  private async togglePrivacy(): Promise<string> {
    const snapshot = this.snapshot ?? (await readOrcaSnapshot(this.orca, []));
    if (!snapshot.hasWorkspace) return "No focused workspace to hide.";
    const name = snapshot.workspaceName || snapshot.worktreeName;
    if (!name) return "The focused workspace has no name to hide.";
    const ignored = this.config.ignoredWorkspaces;
    const hiding = !ignored.includes(name);
    const next = hiding
      ? [...ignored, name]
      : ignored.filter((pattern) => pattern !== name);
    await this.orca.host.call("settings.set", {
      key: "ignoredWorkspaces",
      value: serializeList(next),
    });
    this.config = { ...this.config, ignoredWorkspaces: next };
    this.scheduleRefresh();
    return hiding
      ? "Privacy on for " + name + "."
      : "Privacy off for " + name + ".";
  }

  private observeAgent(payload: unknown): void {
    const event = payload as {
      terminalId?: string;
      paneKey?: string;
      title?: string;
      state?: AgentObservation["state"];
      receivedAt?: number;
      mainAgent?: {
        state?: AgentObservation["state"];
        stateStartedAt?: number;
      };
    };
    const state = event.mainAgent?.state ?? event.state;
    if (
      state !== "working" &&
      state !== "blocked" &&
      state !== "waiting" &&
      state !== "done"
    )
      return;
    const id = event.terminalId || event.paneKey || "focused";
    const startedAt =
      event.mainAgent?.stateStartedAt ?? event.receivedAt ?? Date.now();
    this.agents.set(id, {
      ...(event.terminalId ? { terminalId: event.terminalId } : {}),
      ...(event.title ? { title: event.title } : {}),
      state,
      stateStartedAt: startedAt,
    });
    if (state !== "done") this.lastActivityAt = Date.now();
  }

  private observeWorkingIntervals(
    agents: readonly PresenceAgent[],
    now: number,
  ): void {
    const working = agents.flatMap((agent) =>
      agent.state === "working"
        ? [
            {
              agentKey: agentIdentity(
                agent.hostId,
                agent.workspaceId,
                agent.terminalId,
                agent.sessionId,
                agent.agent,
              ),
              ...(agent.agent ? { agent: agent.agent } : {}),
              workspaceId: agent.workspaceId,
              startedAt: agent.stateStartedAt,
            },
          ]
        : [],
    );
    this.history.intervals = reconcileWorkingIntervals(
      this.history.intervals,
      working,
      now,
    );
  }

  private async listAgents(): Promise<AgentObservation[]> {
    if (!this.orca.host.has("agents.list")) return [];
    try {
      const result = (await this.orca.host.call("agents.list", {})) as {
        agents?: Array<{
          terminalId: string | null;
          title: string | null;
          agent: string | null;
          state: AgentObservation["state"];
          stateStartedAt: number;
        }>;
      };
      return (result.agents ?? []).map((agent) => ({
        ...(agent.terminalId ? { terminalId: agent.terminalId } : {}),
        ...(agent.agent ? { agent: agent.agent } : {}),
        ...(agent.title ? { title: agent.title } : {}),
        state: agent.state,
        stateStartedAt: agent.stateStartedAt,
      }));
    } catch (error) {
      this.orca.log(error instanceof Error ? error.message : String(error));
      return [];
    }
  }

  private async updateStatusBar(): Promise<void> {
    if (!this.orca.host.has("statusBar.update")) return;
    const state = buildStatusBarState({
      mode: this.statusMode,
      connection: this.client.getConnectionState(),
      coverage: this.global?.presence.coverage ?? "unknown",
      notes: this.global?.presence.coverageNotes.join(", ") ?? "",
      period: this.config.reportingPeriod,
    });
    try {
      await this.orca.host.call("statusBar.update", {
        id: "connection",
        ...state,
        visible: true,
      });
    } catch (error) {
      this.orca.log(error instanceof Error ? error.message : String(error));
    }
  }
}
