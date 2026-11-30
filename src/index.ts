import {
  isPlaceholderClientId,
  parseConfig,
  serializeList,
  type PluginConfig,
} from "./config.js";
import { DiscordIpcClient, type IpcConnectionState } from "./discord-ipc.js";
import {
  readGlobalPresence,
  type GlobalPresenceSnapshot,
} from "./global-adapter.js";
import type { PresenceAgent } from "./global-presence.js";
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
  type WorkingInterval,
} from "./presence-history.js";
import { mergeGlobalPresence } from "./presence-snapshot.js";
import { buildTemplateContext } from "./template-context.js";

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

interface SessionRecord {
  startedAt: number;
  workspaceKey: string;
}

interface HistoryRecord {
  intervals: WorkingInterval[];
}

export interface PresencePreview {
  enabled: boolean;
  configured: boolean;
  connection: IpcConnectionState;
  coverage: string;
  coverageNotes: readonly string[];
  period: string;
  variables: Record<string, string>;
  activity: ReturnType<typeof buildPresence>["activity"];
  suppressed: boolean;
  reason?: string | undefined;
}

const SESSION_KEY = "session";
const HISTORY_KEY = "presence-history";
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
  private preview: PresencePreview | undefined;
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
    this.session = await this.readSession();
    this.history = await this.readHistory();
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
    this.config = await this.readConfig();
    this.client.setClientId(this.config.clientId);
    const global = await readGlobalPresence(this.orca);
    this.global = global;
    const now = Date.now();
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
      this.preview = {
        ...this.previewBase(global, snapshot),
        activity: null,
        suppressed: true,
        reason: "disabled",
      };
      await this.updateStatusBar();
      this.postPreview();
      return;
    }
    this.client.start();
    this.observeWorkingIntervals(global.presence.agents, now);
    await this.persistHistory();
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
      await this.writeSession(this.session);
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
    this.preview = {
      ...this.previewBase(global, snapshot),
      activity: built.activity,
      suppressed: built.suppressed,
      ...(built.reason ? { reason: built.reason } : {}),
    };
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

  private previewBase(
    global: GlobalPresenceSnapshot,
    snapshot: WorkspaceSnapshot,
  ): Omit<PresencePreview, "activity" | "suppressed" | "reason"> {
    return {
      enabled: this.config.enabled,
      configured: !isPlaceholderClientId(this.config.clientId),
      connection: this.client.getConnectionState(),
      coverage: global.presence.coverage,
      coverageNotes: global.presence.coverageNotes,
      period: this.config.reportingPeriod,
      variables: this.variableValues(snapshot),
    };
  }

  private variableValues(snapshot: WorkspaceSnapshot): Record<string, string> {
    const context = buildTemplateContext(this.config, snapshot);
    return Object.fromEntries(
      Object.entries(context)
        .filter(([, value]) => typeof value === "string")
        .map(([key, value]) => [key, value ?? ""]),
    );
  }

  private emptyPreview(): PresencePreview {
    return {
      enabled: this.config.enabled,
      configured: !isPlaceholderClientId(this.config.clientId),
      connection: this.client.getConnectionState(),
      coverage: "unknown",
      coverageNotes: [],
      period: this.config.reportingPeriod,
      variables: {},
      activity: null,
      suppressed: true,
      reason: "disabled",
    };
  }

  private currentPreview(): PresencePreview {
    return this.preview ?? this.emptyPreview();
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
              agentKey: [
                agent.hostId ?? "",
                agent.workspaceId,
                agent.terminalId ?? agent.sessionId ?? agent.agent ?? "",
              ].join("\0"),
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

  private async readConfig(): Promise<PluginConfig> {
    if (!this.orca.host.has("settings.get")) return parseConfig(undefined);
    try {
      const result = (await this.orca.host.call("settings.get", {})) as {
        settings?: Record<string, unknown>;
      };
      return parseConfig(result.settings);
    } catch (error) {
      this.orca.log(error instanceof Error ? error.message : String(error));
      return this.config;
    }
  }

  private async readSession(): Promise<SessionRecord | undefined> {
    if (!this.orca.host.has("storage.get")) return undefined;
    try {
      const result = (await this.orca.host.call("storage.get", {
        key: SESSION_KEY,
      })) as { value?: SessionRecord };
      const value = result.value;
      if (
        !value ||
        typeof value.startedAt !== "number" ||
        typeof value.workspaceKey !== "string"
      )
        return undefined;
      return value;
    } catch (error) {
      this.orca.log(error instanceof Error ? error.message : String(error));
      return undefined;
    }
  }

  private async writeSession(session: SessionRecord): Promise<void> {
    if (!this.orca.host.has("storage.set")) return;
    try {
      await this.orca.host.call("storage.set", {
        key: SESSION_KEY,
        value: session,
      });
    } catch (error) {
      this.orca.log(error instanceof Error ? error.message : String(error));
    }
  }

  private async readHistory(): Promise<HistoryRecord> {
    if (!this.orca.host.has("storage.get")) return { intervals: [] };
    try {
      const result = (await this.orca.host.call("storage.get", {
        key: HISTORY_KEY,
      })) as { value?: HistoryRecord };
      const intervals = result.value?.intervals;
      if (!Array.isArray(intervals)) return { intervals: [] };
      return {
        intervals: intervals.filter(
          (interval) =>
            interval &&
            typeof interval.agentKey === "string" &&
            typeof interval.workspaceId === "string" &&
            typeof interval.startedAt === "number" &&
            (interval.endedAt === null || typeof interval.endedAt === "number"),
        ),
      };
    } catch (error) {
      this.orca.log(error instanceof Error ? error.message : String(error));
      return { intervals: [] };
    }
  }

  private async persistHistory(): Promise<void> {
    if (!this.orca.host.has("storage.set")) return;
    try {
      await this.orca.host.call("storage.set", {
        key: HISTORY_KEY,
        value: this.history,
      });
    } catch (error) {
      this.orca.log(error instanceof Error ? error.message : String(error));
    }
  }

  private async updateStatusBar(): Promise<void> {
    if (!this.orca.host.has("statusBar.update")) return;
    const connection = this.client.getConnectionState();
    const text =
      this.statusMode === "off"
        ? "RPC off"
        : connection === "connected"
          ? this.statusMode === "idle"
            ? "RPC idle"
            : "RPC on"
          : connection === "connecting"
            ? "RPC connecting"
            : "RPC offline";
    const coverage = this.global?.presence.coverage ?? "unknown";
    const notes = this.global?.presence.coverageNotes.join(", ") ?? "";
    const tooltip = [
      "Orca Discord RPC",
      "Discord " + connection,
      coverage + " data coverage",
      notes,
      "Period: " + this.config.reportingPeriod,
    ]
      .filter(Boolean)
      .join(" · ");
    try {
      await this.orca.host.call("statusBar.update", {
        id: "connection",
        text,
        icon: connection === "connected" ? "activity" : "warning",
        tone:
          this.statusMode === "off"
            ? "neutral"
            : connection === "connected"
              ? "success"
              : "warning",
        tooltip,
        visible: true,
      });
    } catch (error) {
      this.orca.log(error instanceof Error ? error.message : String(error));
    }
  }
}
