import { randomUUID } from "node:crypto";
import { stat } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";

import type { DiscordActivity } from "./presence-builder.js";
import type { IpcConnectionState } from "./presence-types.js";

export type { IpcConnectionState } from "./presence-types.js";
import { activityFingerprint } from "./presence-builder.js";

export const DISCORD_MIN_UPDATE_MS = 15_000;
export const IPC_OP = {
  HANDSHAKE: 0,
  FRAME: 1,
  CLOSE: 2,
  PING: 3,
  PONG: 4,
} as const;

const MAX_FRAME = 1_048_576;
const MAX_BACKOFF_MS = 60_000;

export interface DiscordIpcLogger {
  (message: string): void;
}

export interface DiscordIpcOptions {
  clientId: string;
  log?: DiscordIpcLogger;
  minIntervalMs?: number;
  candidates?: readonly string[];
  now?: () => number;
}

interface PendingFrame {
  op: number;
  payload: unknown;
}

/**
 * Pure Node Discord IPC client. Never throws to the host: a missing Discord
 * client only schedules a reconnect.
 */
export class DiscordIpcClient {
  private readonly log: DiscordIpcLogger;
  private readonly minIntervalMs: number;
  private readonly now: () => number;
  private clientId: string;
  private candidates: readonly string[] | undefined;
  private socket: net.Socket | undefined;
  private parser = new FrameParser();
  private ready = false;
  private disposed = false;
  private connecting = false;
  private attempt = 0;
  private reconnectTimer: NodeJS.Timeout | undefined;
  private flushTimer: NodeJS.Timeout | undefined;
  private pending: DiscordActivity | null | undefined;
  private activity: DiscordActivity | null | undefined;
  private lastSent = "";
  private lastSentAt = 0;
  private lastLoggedError = "";
  private state: IpcConnectionState = "disconnected";
  private readonly stateListeners = new Set<
    (state: IpcConnectionState) => void
  >();

  constructor(options: DiscordIpcOptions) {
    this.clientId = options.clientId;
    this.log = options.log ?? (() => undefined);
    this.minIntervalMs = options.minIntervalMs ?? DISCORD_MIN_UPDATE_MS;
    this.now = options.now ?? Date.now;
    this.candidates = options.candidates;
  }

  getConnectionState(): IpcConnectionState {
    return this.state;
  }

  onStateChange(listener: (state: IpcConnectionState) => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  private setState(state: IpcConnectionState): void {
    if (this.state === state) return;
    this.state = state;
    for (const listener of this.stateListeners) listener(state);
  }

  setClientId(clientId: string): void {
    if (this.clientId === clientId) return;
    this.clientId = clientId;
    this.dropSocket();
    if (!this.disposed) this.scheduleReconnect(0);
  }

  reconnect(): void {
    if (this.disposed) return;
    this.dropSocket();
    this.scheduleReconnect(0);
  }

  start(): void {
    if (this.disposed) return;
    this.scheduleReconnect(0);
  }

  /** Queue an activity. Identical payloads are skipped. Discord's 15s gate is enforced. */
  setActivity(activity: DiscordActivity | null): void {
    if (this.disposed) return;
    this.activity = activity;
    this.pending = activity;
    this.scheduleFlush();
  }

  async clearAndClose(): Promise<void> {
    this.disposed = true;
    this.clearTimers();
    if (this.socket && this.ready) {
      try {
        this.write(IPC_OP.FRAME, {
          cmd: "SET_ACTIVITY",
          args: { pid: process.pid, activity: null },
          nonce: randomUUID(),
        });
      } catch {
        // Closing the socket also drops the presence.
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    this.socket?.destroy();
    this.socket = undefined;
    this.ready = false;
    this.setState("disconnected");
  }

  private scheduleReconnect(delayMs: number): void {
    if (this.disposed || this.reconnectTimer || this.ready) return;
    if (this.state !== "connecting") this.setState("connecting");
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      void this.connect().catch((error: unknown) => {
        this.logError(error instanceof Error ? error.message : String(error));
        this.setState("disconnected");
        this.scheduleReconnect(this.backoff());
      });
    }, delayMs);
    this.reconnectTimer.unref?.();
  }

  private backoff(): number {
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** this.attempt);
    this.attempt = Math.min(this.attempt + 1, 6);
    return delay;
  }

  private async connect(): Promise<void> {
    if (this.disposed || this.connecting || this.ready) return;
    this.connecting = true;
    try {
      const found = await this.openFirstSocket();
      if (this.disposed) {
        found?.destroy();
        return;
      }
      if (!found) {
        this.setState("disconnected");
        this.logError(
          "Discord IPC socket not found. Is the Discord desktop app running?",
        );
        this.scheduleReconnect(this.backoff());
        return;
      }
      this.socket = found;
      this.lastSent = "";
      this.pending = this.activity;
      this.ready = true;
      this.setState("connected");
      this.attempt = 0;
      this.lastLoggedError = "";
      this.log("Connected to Discord IPC.");
      this.scheduleFlush();
    } finally {
      this.connecting = false;
    }
  }

  private async openFirstSocket(): Promise<net.Socket | null> {
    const candidates = this.candidates ?? (await existingIpcCandidates());
    for (const candidate of candidates) {
      if (this.disposed) return null;
      const socket = await this.handshake(candidate);
      if (socket) return socket;
    }
    return null;
  }

  private handshake(ipcPath: string): Promise<net.Socket | null> {
    return new Promise((resolve) => {
      const socket = net.createConnection(ipcPath);
      let settled = false;
      const finish = (value: net.Socket | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (!value) socket.destroy();
        resolve(value);
      };
      const timer = setTimeout(() => finish(null), 700);
      this.parser = new FrameParser();
      socket.once("connect", () => {
        socket.write(
          encodeFrame(IPC_OP.HANDSHAKE, { v: 1, client_id: this.clientId }),
        );
      });
      socket.on("data", (chunk: Buffer) => {
        let frames: PendingFrame[];
        try {
          frames = this.parser.push(chunk);
        } catch (error) {
          this.logError(error instanceof Error ? error.message : String(error));
          finish(null);
          return;
        }
        for (const frame of frames) {
          if (frame.op === IPC_OP.PING) {
            socket.write(encodeFrame(IPC_OP.PONG, frame.payload ?? {}));
            continue;
          }
          if (frame.op === IPC_OP.CLOSE) {
            finish(null);
            return;
          }
          if (isReady(frame)) {
            this.bindSocket(socket);
            finish(socket);
            return;
          }
        }
      });
      socket.once("error", () => finish(null));
      socket.once("close", () => finish(null));
    });
  }

  private bindSocket(socket: net.Socket): void {
    socket.removeAllListeners("data");
    socket.removeAllListeners("error");
    socket.removeAllListeners("close");
    socket.on("data", (chunk: Buffer) => {
      try {
        for (const frame of this.parser.push(chunk))
          this.onFrame(socket, frame);
      } catch (error) {
        this.logError(error instanceof Error ? error.message : String(error));
        socket.destroy();
      }
    });
    socket.on("error", (error) => {
      this.logError(error.message);
    });
    socket.on("close", () => {
      if (this.socket !== socket) return;
      this.socket = undefined;
      this.ready = false;
      this.setState("disconnected");
      if (!this.disposed) {
        this.logError("Discord IPC closed. Reconnecting.");
        this.scheduleReconnect(this.backoff());
      }
    });
  }

  private onFrame(socket: net.Socket, frame: PendingFrame): void {
    if (frame.op === IPC_OP.PING) {
      socket.write(encodeFrame(IPC_OP.PONG, frame.payload ?? {}));
      return;
    }
    if (frame.op === IPC_OP.CLOSE) {
      socket.destroy();
      return;
    }
    const payload = frame.payload as {
      evt?: string;
      data?: { message?: string };
    } | null;
    if (payload && payload.evt === "ERROR") {
      this.logError(payload.data?.message ?? "Discord rejected an IPC frame.");
    }
  }

  private scheduleFlush(): void {
    if (this.flushTimer || this.pending === undefined) return;
    const elapsed = this.now() - this.lastSentAt;
    const wait =
      this.lastSentAt === 0 ? 0 : Math.max(0, this.minIntervalMs - elapsed);
    this.flushTimer = setTimeout(() => {
      this.flushTimer = undefined;
      this.flush();
    }, wait);
    this.flushTimer.unref?.();
  }

  private flush(): void {
    if (!this.ready || !this.socket || this.pending === undefined) {
      if (this.pending !== undefined && !this.disposed) this.scheduleFlush();
      return;
    }
    const fingerprint = activityFingerprint(this.pending);
    if (fingerprint === this.lastSent) {
      this.pending = undefined;
      return;
    }
    const activity = this.pending;
    this.pending = undefined;
    try {
      this.write(IPC_OP.FRAME, {
        cmd: "SET_ACTIVITY",
        args: { pid: process.pid, activity },
        nonce: randomUUID(),
      });
      this.lastSent = fingerprint;
      this.lastSentAt = this.now();
    } catch (error) {
      this.pending = activity;
      this.logError(error instanceof Error ? error.message : String(error));
    }
  }

  private write(op: number, payload: unknown): void {
    if (!this.socket || this.socket.destroyed)
      throw new Error("Discord IPC socket is not open.");
    this.socket.write(encodeFrame(op, payload));
  }

  private clearTimers(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.reconnectTimer = undefined;
    this.flushTimer = undefined;
  }

  private dropSocket(): void {
    this.ready = false;
    this.setState("disconnected");
    this.socket?.destroy();
    this.socket = undefined;
    this.lastSent = "";
  }

  private logError(message: string): void {
    if (this.lastLoggedError === message) return;
    this.lastLoggedError = message;
    this.log(message);
  }
}

export function listIpcCandidates(
  env: NodeJS.ProcessEnv = process.env,
  platform = process.platform,
): string[] {
  const slots = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  if (platform === "win32") {
    return slots.flatMap((slot) => [
      `\\\\?\\pipe\\discord-ipc-${slot}`,
      `\\\\.\\pipe\\discord-ipc-${slot}`,
    ]);
  }
  const bases: string[] = [];
  const push = (value: string | undefined) => {
    if (!value) return;
    if (!bases.includes(value)) bases.push(value);
  };
  push(env.XDG_RUNTIME_DIR);
  push(env.TMPDIR);
  push(env.TMP);
  push(env.TEMP);
  push(os.tmpdir());
  push("/tmp");
  const runtime = env.XDG_RUNTIME_DIR;
  if (runtime) {
    for (const app of [
      "com.discordapp.Discord",
      "com.discordapp.DiscordCanary",
      "com.discordapp.DiscordPTB",
    ]) {
      push(path.join(runtime, "app", app));
    }
    for (const snap of [
      "snap.discord",
      "snap.discord-canary",
      "snap.discord-ptb",
    ]) {
      push(path.join(runtime, snap));
    }
  }
  return bases.flatMap((base) =>
    slots.map((slot) => path.join(base, `discord-ipc-${slot}`)),
  );
}

export async function existingIpcCandidates(
  env?: NodeJS.ProcessEnv,
  platform = process.platform,
): Promise<string[]> {
  const candidates = listIpcCandidates(env, platform);
  if (platform === "win32") return candidates;
  const existing: string[] = [];
  for (const candidate of candidates) {
    try {
      const info = await stat(candidate);
      if (info.isSocket() || info.isFIFO()) existing.push(candidate);
    } catch {
      // Missing path is the common case when Discord is closed.
    }
  }
  return existing;
}

export function encodeFrame(op: number, payload: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(payload));
  const header = Buffer.alloc(8);
  header.writeUInt32LE(op, 0);
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

export class FrameParser {
  private buffer = Buffer.alloc(0);

  push(chunk: Buffer): PendingFrame[] {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const frames: PendingFrame[] = [];
    while (this.buffer.length >= 8) {
      const op = this.buffer.readUInt32LE(0);
      const length = this.buffer.readUInt32LE(4);
      if (length > MAX_FRAME)
        throw new Error("Discord IPC frame is too large.");
      if (this.buffer.length < 8 + length) break;
      const body = this.buffer.subarray(8, 8 + length);
      this.buffer = this.buffer.subarray(8 + length);
      frames.push({ op, payload: decodeJson(body) });
    }
    return frames;
  }
}

function decodeJson(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString("utf8")) as unknown;
  } catch {
    return {};
  }
}

function isReady(frame: PendingFrame): boolean {
  if (frame.op !== IPC_OP.FRAME) return false;
  const payload = frame.payload as {
    cmd?: string;
    evt?: string;
    data?: { user?: unknown };
  } | null;
  return Boolean(payload && (payload.evt === "READY" || payload.data?.user));
}
