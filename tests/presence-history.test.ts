import { expect, test } from "bun:test";

import {
  computeWorkTime,
  formatAgentHours,
  reconcileWorkingIntervals,
  reportingWindow,
  summarizeHistory,
  type HistoryInput,
  type WorkingInterval,
} from "../src/presence-history.js";
import type { RecentSession } from "../src/global-adapter.js";

const now = 1_700_000_000_000;
const day = 86_400_000;

function session(overrides: Partial<RecentSession> = {}): RecentSession {
  return {
    sessionId: "s1",
    agent: "codex",
    title: "Fix the bug",
    workspaceId: "local::a",
    hostId: "local",
    branch: "main",
    createdAt: now - day,
    updatedAt: now - 1000,
    messageCount: 12,
    totalTokens: 35_100_000_000,
    running: false,
    ...overrides,
  };
}

function input(overrides: Partial<HistoryInput> = {}): HistoryInput {
  return {
    period: "session",
    customDays: 7,
    nowMs: now,
    sessionStartedAtMs: now - 2 * 3_600_000,
    intervals: [],
    sessions: [],
    sessionsAvailable: true,
    sessionsTruncated: false,
    ...overrides,
  };
}

test("work time sums agent-hours, so overlapping agents multiply time", () => {
  const intervals: WorkingInterval[] = [
    {
      agentKey: "a",
      agent: "codex",
      workspaceId: "a",
      startedAt: now - 3_600_000,
      endedAt: now,
    },
    {
      agentKey: "b",
      agent: "claude",
      workspaceId: "b",
      startedAt: now - 1_800_000,
      endedAt: now,
    },
  ];
  expect(computeWorkTime(intervals, 0, now)).toBe(5_400_000);
  expect(formatAgentHours(5_400_000)).toBe("1.5h");
  expect(summarizeHistory(input({ intervals })).workTimeDisplay).toBe(
    "1.5h agent-hours",
  );
});

test("work time clips intervals to the reporting window", () => {
  const intervals: WorkingInterval[] = [
    {
      agentKey: "a",
      agent: "codex",
      workspaceId: "a",
      startedAt: now - 10 * 3_600_000,
      endedAt: now - 8 * 3_600_000,
    },
    {
      agentKey: "b",
      agent: "claude",
      workspaceId: "b",
      startedAt: now - 9 * 3_600_000,
      endedAt: null,
    },
  ];
  const windowStart = now - 4 * 3_600_000;
  expect(computeWorkTime(intervals, windowStart, now)).toBe(4 * 3_600_000);
});

test("reporting window honors session, day, rolling days, custom, and all", () => {
  const base = {
    nowMs: now,
    customDays: 7,
    sessionStartedAtMs: now - 5 * day,
    intervals: [],
    sessions: [],
  };
  expect(reportingWindow({ ...base, period: "session" }).startMs).toBe(
    now - 5 * day,
  );
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  expect(reportingWindow({ ...base, period: "today" }).startMs).toBe(
    today.getTime(),
  );
  expect(reportingWindow({ ...base, period: "week" }).startMs).toBe(
    now - 7 * day,
  );
  expect(reportingWindow({ ...base, period: "month" }).startMs).toBe(
    now - 30 * day,
  );
  expect(
    reportingWindow({ ...base, period: "custom", customDays: 3 }).startMs,
  ).toBe(now - 3 * day);
  const earliest = now - 40 * day;
  expect(
    reportingWindow({
      ...base,
      period: "all",
      sessions: [session({ updatedAt: earliest })],
    }).startMs,
  ).toBe(earliest);
  expect(reportingWindow({ ...base, period: "all" }).label).toBe(
    "All available",
  );
});

test("recent session is local-only, bounded, and labeled by coverage", () => {
  const result = summarizeHistory(
    input({
      period: "week",
      sessions: [
        session({
          sessionId: "old",
          updatedAt: now - 20 * day,
          totalTokens: 1,
        }),
        session({
          sessionId: "new",
          updatedAt: now - 1000,
          totalTokens: 35_100_000_000,
          running: true,
        }),
      ],
      sessionsTruncated: true,
    }),
  );
  expect(result.recentSession?.sessionId).toBe("new");
  expect(result.recentSession?.title).toBe("Fix the bug");
  expect(result.recentSessionTokens).toBe("35100000000");
  expect(result.recentSessionTokensShort).toBe("35.1b");
  expect(result.sessionsCompleted).toBe(0);
  expect(result.historyCoverage).toBe("partial");
  expect(result.historyNote).toContain("not a global token total");
  expect(result.agentsUsed).toBe(1);
  expect(result.workspacesUsed).toBe(1);
});

test("missing history is unavailable rather than zero", () => {
  const result = summarizeHistory(
    input({ sessionsAvailable: false, sessions: [] }),
  );
  expect(result.historyCoverage).toBe("unavailable");
  expect(result.recentSession).toBeUndefined();
  expect(result.recentSessionTokens).toBe("");
  expect(result.workTimeHours).toBe("0h");
});

test("repeated refreshes of a working Agent keep one interval", () => {
  const startedAt = now - 3_600_000;
  const agent = {
    agentKey: "local\0a\0t1",
    agent: "codex",
    workspaceId: "local::a",
    startedAt,
  };
  let intervals = reconcileWorkingIntervals([], [agent], now);
  expect(intervals).toHaveLength(1);
  for (let refresh = 1; refresh <= 5; refresh += 1) {
    intervals = reconcileWorkingIntervals(
      intervals,
      [agent],
      now + refresh * 15_000,
    );
  }
  expect(intervals).toHaveLength(1);
  expect(intervals[0]?.endedAt).toBeNull();
  expect(computeWorkTime(intervals, 0, now + 75_000)).toBe(3_600_000 + 75_000);
});

test("an Agent that stops then restarts gets a new interval, not an overlap", () => {
  const agent = {
    agentKey: "local\0a\0t1",
    agent: "codex",
    workspaceId: "local::a",
    startedAt: now - 3_600_000,
  };
  const started = reconcileWorkingIntervals([], [agent], now);
  const stopped = reconcileWorkingIntervals(started, [], now + 60_000);
  expect(stopped[0]?.endedAt).toBe(now + 60_000);
  const restarted = reconcileWorkingIntervals(
    stopped,
    [{ ...agent, startedAt: now + 120_000 }],
    now + 120_000,
  );
  expect(restarted).toHaveLength(2);
  expect(restarted[0]?.endedAt).toBe(now + 60_000);
  expect(restarted[1]?.endedAt).toBeNull();
  expect(computeWorkTime(restarted, 0, now + 180_000)).toBe(3_720_000);
});
