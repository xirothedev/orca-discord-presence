import {
  isPlaceholderClientId,
  parseConfig,
  serializeList,
  type PluginConfig,
} from "./config.js";
import { DiscordIpcClient } from "./discord-ipc.js";
import {
  readOrcaSnapshot,
  workspaceKey,
  type AgentObservation,
  type OrcaHost,
} from "./orca-adapter.js";
import {
  buildPresence,
  resolveSessionStart,
  type WorkspaceSnapshot,
} from "./presence-builder.js";

/**
 * Worker entry. Orca calls the default export, not a named `activate`.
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
}

interface SessionRecord {
  startedAt: number;
  workspaceKey: string;
}

const SESSION_KEY = "session";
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
      this.orca.events.on("agent.status.changed", (payload) => {
        this.observeAgent(payload);
        this.scheduleRefresh();
      }),
    );
    this.refreshTimer = setInterval(() => this.scheduleRefresh(), REFRESH_MS);
    this.refreshTimer.unref?.();
    this.session = await this.readSession();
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
    if (!this.config.enabled || isPlaceholderClientId(this.config.clientId)) {
      this.client.setActivity(null);
      await this.updateStatusBar();
      return;
    }
    this.client.start();
    const listed = await this.listAgents();
    const observations = listed.length > 0 ? listed : [...this.agents.values()];
    this.snapshot = await readOrcaSnapshot(this.orca, observations);
    const key = workspaceKey(this.snapshot);
    const now = Date.now();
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
      snapshot: this.snapshot,
      nowMs: now,
      sessionStartedAtMs: startedAt,
      lastActivityAtMs: this.lastActivityAt,
    });
    this.client.setActivity(built.activity);
    await this.updateStatusBar(
      built.suppressed ? "off" : built.idle ? "idle" : "on",
    );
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
    return hiding ? `Privacy on for ${name}.` : `Privacy off for ${name}.`;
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

  private async updateStatusBar(
    mode: "on" | "off" | "idle" = this.config.enabled ? "on" : "off",
  ): Promise<void> {
    if (!this.orca.host.has("statusBar.update")) return;
    const text =
      mode === "off" ? "RPC off" : mode === "idle" ? "RPC idle" : "RPC on";
    try {
      await this.orca.host.call("statusBar.update", {
        id: "connection",
        text,
        icon: mode === "off" ? "pause" : "activity",
        tooltip: "Orca Discord RPC",
        visible: true,
      });
    } catch (error) {
      this.orca.log(error instanceof Error ? error.message : String(error));
    }
  }
}
