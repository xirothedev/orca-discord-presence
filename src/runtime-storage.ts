import { parseConfig, type PluginConfig } from "./config.js";
import type { OrcaHost } from "./orca-adapter.js";
import type { WorkingInterval } from "./presence-history.js";

/** Orca-owned storage for session timestamps and observed working intervals. */

export interface SessionRecord {
  startedAt: number;
  workspaceKey: string;
}

export interface HistoryRecord {
  intervals: WorkingInterval[];
}

const SESSION_KEY = "session";
const HISTORY_KEY = "presence-history";

async function safeRead<T>(
  host: OrcaHost,
  key: string,
): Promise<T | undefined> {
  if (!host.host.has("storage.get")) return undefined;
  try {
    const result = (await host.host.call("storage.get", { key })) as {
      value?: T;
    };
    return result.value;
  } catch (error) {
    host.log(error instanceof Error ? error.message : String(error));
    return undefined;
  }
}

async function safeWrite(
  host: OrcaHost,
  key: string,
  value: unknown,
): Promise<void> {
  if (!host.host.has("storage.set")) return;
  try {
    await host.host.call("storage.set", { key, value });
  } catch (error) {
    host.log(error instanceof Error ? error.message : String(error));
  }
}

export async function readRuntimeConfig(
  host: OrcaHost,
  fallback: PluginConfig,
): Promise<PluginConfig> {
  if (!host.host.has("settings.get")) return parseConfig(undefined);
  try {
    const result = (await host.host.call("settings.get", {})) as {
      settings?: Record<string, unknown>;
    };
    return parseConfig(result.settings);
  } catch (error) {
    host.log(error instanceof Error ? error.message : String(error));
    return fallback;
  }
}

export async function readSession(
  host: OrcaHost,
): Promise<SessionRecord | undefined> {
  const value = await safeRead<SessionRecord>(host, SESSION_KEY);
  if (
    !value ||
    typeof value.startedAt !== "number" ||
    typeof value.workspaceKey !== "string"
  )
    return undefined;
  return value;
}

export function writeSession(
  host: OrcaHost,
  session: SessionRecord,
): Promise<void> {
  return safeWrite(host, SESSION_KEY, session);
}

export async function readHistory(host: OrcaHost): Promise<HistoryRecord> {
  const value = await safeRead<HistoryRecord>(host, HISTORY_KEY);
  const intervals = value?.intervals;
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
}

export function persistHistory(
  host: OrcaHost,
  history: HistoryRecord,
): Promise<void> {
  return safeWrite(host, HISTORY_KEY, history);
}
