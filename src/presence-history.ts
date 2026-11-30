import type { ReportingPeriod } from "./reporting-periods.js";
import {
  customPeriodLabel,
  REPORTING_PERIOD_LABELS,
} from "./reporting-periods.js";
import type { RecentSession } from "./global-adapter.js";
import { shortTokenTotal } from "./short-token-total.js";

/**
 * Historical values honor the selected reporting period. Live status values
 * never do: they are snapshots taken at refresh time.
 */

const DAY_MS = 86_400_000;

export interface WorkingInterval {
  agentKey: string;
  agent?: string;
  workspaceId: string;
  startedAt: number;
  endedAt: number | null;
}

export interface HistoryInput {
  period: ReportingPeriod;
  customDays: number;
  nowMs: number;
  sessionStartedAtMs: number;
  intervals: readonly WorkingInterval[];
  sessions: readonly RecentSession[];
  sessionsAvailable: boolean;
  sessionsTruncated: boolean;
}

export interface RecentSessionSummary {
  sessionId: string;
  agent: string;
  title: string;
  workspaceId: string;
  hostId: string;
  branch: string;
  createdAt: number | null;
  totalTokens: number;
  messageCount: number;
  updatedAt: number;
  running: boolean;
}

export interface HistorySummary {
  periodLabel: string;
  windowStartMs: number;
  workTimeMs: number;
  workTimeHours: string;
  workTimeDisplay: string;
  sessionsCompleted: number;
  agentsUsed: number;
  workspacesUsed: number;
  recentSession?: RecentSessionSummary;
  recentSessionTokens: string;
  recentSessionTokensShort: string;
  sessionsTruncated: boolean;
  historyCoverage: "local" | "partial" | "unavailable";
  historyNote: string;
}

export function reportingWindow(input: {
  period: ReportingPeriod;
  customDays: number;
  nowMs: number;
  sessionStartedAtMs: number;
  intervals: readonly WorkingInterval[];
  sessions: readonly RecentSession[];
}): { startMs: number; label: string } {
  switch (input.period) {
    case "today": {
      const date = new Date(input.nowMs);
      date.setHours(0, 0, 0, 0);
      return { startMs: date.getTime(), label: REPORTING_PERIOD_LABELS.today };
    }
    case "week":
      return {
        startMs: input.nowMs - 7 * DAY_MS,
        label: REPORTING_PERIOD_LABELS.week,
      };
    case "month":
      return {
        startMs: input.nowMs - 30 * DAY_MS,
        label: REPORTING_PERIOD_LABELS.month,
      };
    case "custom":
      return {
        startMs: input.nowMs - input.customDays * DAY_MS,
        label: customPeriodLabel(input.customDays),
      };
    case "all": {
      const candidates = [
        input.sessionStartedAtMs,
        ...input.intervals.map((interval) => interval.startedAt),
        ...input.sessions.map((session) => session.updatedAt),
      ].filter((value) => Number.isFinite(value) && value > 0);
      return {
        startMs: candidates.length > 0 ? Math.min(...candidates) : 0,
        label: "All available",
      };
    }
    case "session":
    default:
      return {
        startMs: input.sessionStartedAtMs,
        label: REPORTING_PERIOD_LABELS.session,
      };
  }
}

export function computeWorkTime(
  intervals: readonly WorkingInterval[],
  windowStartMs: number,
  nowMs: number,
): number {
  let total = 0;
  for (const interval of intervals) {
    const start = Math.max(interval.startedAt, windowStartMs);
    const end = Math.min(interval.endedAt ?? nowMs, nowMs);
    if (end > start) total += end - start;
  }
  return total;
}

export interface WorkingAgentInput {
  agentKey: string;
  agent?: string;
  workspaceId: string;
  startedAt: number;
}

/**
 * Reconciles observed working Agents into open/closed intervals. An Agent that
 * stays working keeps its original open interval, so periodic refreshes cannot
 * multiply work time.
 */
export function reconcileWorkingIntervals(
  previous: readonly WorkingInterval[],
  working: readonly WorkingAgentInput[],
  nowMs: number,
): WorkingInterval[] {
  const open = new Map<string, WorkingInterval>();
  for (const interval of previous) {
    if (interval.endedAt === null)
      open.set(interval.agentKey + "\0" + interval.workspaceId, interval);
  }
  const stillWorking = new Set<string>();
  const next = [...previous];
  for (const agent of working) {
    const key = agent.agentKey + "\0" + agent.workspaceId;
    stillWorking.add(key);
    if (open.has(key)) continue;
    next.push({
      agentKey: agent.agentKey,
      ...(agent.agent ? { agent: agent.agent } : {}),
      workspaceId: agent.workspaceId,
      startedAt:
        Number.isFinite(agent.startedAt) && agent.startedAt <= nowMs
          ? agent.startedAt
          : nowMs,
      endedAt: null,
    });
  }
  for (const [key, interval] of open) {
    if (!stillWorking.has(key)) interval.endedAt = nowMs;
  }
  return next
    .filter((interval) => nowMs - interval.startedAt < 30 * DAY_MS)
    .slice(-2000);
}

export function formatAgentHours(ms: number): string {
  const hours = ms / 3_600_000;
  if (hours === 0) return "0h";
  if (hours < 0.1) return "<0.1h";
  return (Math.round(hours * 10) / 10).toString() + "h";
}

export function summarizeHistory(input: HistoryInput): HistorySummary {
  const window = reportingWindow(input);
  const workTimeMs = computeWorkTime(
    input.intervals,
    window.startMs,
    input.nowMs,
  );
  const inWindow = input.sessions.filter(
    (session) => session.updatedAt >= window.startMs,
  );
  const sorted = [...inWindow].sort(
    (left, right) => right.updatedAt - left.updatedAt,
  );
  const recent = sorted[0];
  const agents = new Set<string>();
  const workspaces = new Set<string>();
  for (const interval of input.intervals) {
    if ((interval.endedAt ?? input.nowMs) < window.startMs) continue;
    if (interval.agent) agents.add(interval.agent);
    workspaces.add(interval.workspaceId);
  }
  for (const session of inWindow) {
    if (session.agent) agents.add(session.agent);
    if (session.workspaceId) workspaces.add(session.workspaceId);
  }

  const hasIntervals = input.intervals.length > 0;
  const hasSessions = input.sessionsAvailable && input.sessions.length > 0;
  const historyCoverage =
    !hasIntervals && !hasSessions
      ? "unavailable"
      : input.sessionsTruncated
        ? "partial"
        : "local";
  const historyNote =
    !hasIntervals && !hasSessions
      ? "No history data available."
      : "Session history is local and bounded; not a global token total.";

  return {
    periodLabel: window.label,
    windowStartMs: window.startMs,
    workTimeMs,
    workTimeHours: formatAgentHours(workTimeMs),
    workTimeDisplay: formatAgentHours(workTimeMs) + " agent-hours",
    sessionsCompleted: inWindow.filter((session) => !session.running).length,
    agentsUsed: agents.size,
    workspacesUsed: workspaces.size,
    ...(recent
      ? {
          recentSession: {
            sessionId: recent.sessionId,
            agent: recent.agent,
            title: recent.title,
            workspaceId: recent.workspaceId ?? "",
            hostId: recent.hostId,
            branch: recent.branch ?? "",
            createdAt: recent.createdAt,
            totalTokens: recent.totalTokens,
            messageCount: recent.messageCount,
            updatedAt: recent.updatedAt,
            running: recent.running,
          },
        }
      : {}),
    recentSessionTokens: recent ? String(recent.totalTokens) : "",
    recentSessionTokensShort: recent
      ? shortTokenTotal(String(recent.totalTokens))
      : "",
    sessionsTruncated: input.sessionsTruncated,
    historyCoverage,
    historyNote,
  };
}
