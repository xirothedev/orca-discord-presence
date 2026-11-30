import { expect, test } from "bun:test";

import {
  readGlobalPresence,
  type RecentSession,
} from "../src/global-adapter.js";
import type { OrcaHost } from "../src/orca-adapter.js";

interface Call {
  method: string;
  params?: Record<string, unknown> | undefined;
}

function fakeHost(options: {
  minor?: number;
  methods?: string[];
  workspaces?: unknown;
  agentsByWorkspace?: Record<string, unknown>;
  sessions?: { sessions?: RecentSession[]; truncated?: boolean };
  failWorkspaces?: string[];
  log?: string[];
}): { host: OrcaHost; calls: Call[] } {
  const calls: Call[] = [];
  const methods = options.methods ?? [
    "workspace.list",
    "agents.list",
    "agent.listSessions",
  ];
  const host: OrcaHost = {
    api: { major: 1, minor: options.minor ?? 10 },
    log: (message) => options.log?.push(message),
    host: {
      has: (method) => methods.includes(method),
      call: async (method, params) => {
        calls.push({ method, params });
        if (method === "workspace.list")
          return options.workspaces ?? { workspaces: [], truncated: false };
        if (method === "agents.list") {
          const workspaceId = String(params?.workspaceId ?? "focused");
          if (options.failWorkspaces?.includes(workspaceId))
            throw new Error("offline host");
          return options.agentsByWorkspace?.[workspaceId] ?? { agents: [] };
        }
        if (method === "agent.listSessions")
          return options.sessions ?? { sessions: [] };
        throw new Error("unexpected method " + method);
      },
    },
  };
  return { host, calls };
}

test("reads every reachable workspace and agent with host-qualified identity", async () => {
  const { host, calls } = fakeHost({
    workspaces: {
      workspaces: [
        {
          id: "a",
          name: "alpha",
          path: "/a",
          branch: "main",
          hostId: "local",
          kind: "worktree",
        },
        {
          id: "b",
          name: "beta",
          path: "/b",
          branch: null,
          hostId: "ssh:dev",
          kind: "folder",
        },
      ],
      truncated: false,
      statusTruncated: false,
    },
    agentsByWorkspace: {
      a: {
        agents: [
          {
            terminalId: "t1",
            title: "alpha pane",
            agent: "codex",
            state: "working",
            stateStartedAt: 20,
            sessionId: "s1",
            task: { title: "Fix bug" },
          },
        ],
      },
      b: {
        agents: [
          {
            terminalId: "t2",
            title: null,
            agent: "claude",
            state: "waiting",
            stateStartedAt: 10,
          },
        ],
      },
    },
    sessions: {
      sessions: [{ sessionId: "s1", totalTokens: 123 } as RecentSession],
      truncated: false,
    },
  });

  const result = await readGlobalPresence(host);
  expect(result.presence.workspaceCount).toBe(2);
  expect(result.presence.hostCount).toBe(2);
  expect(result.presence.counts).toEqual({
    agents: 2,
    working: 1,
    waiting: 1,
    blocked: 0,
    done: 0,
    engaged: 2,
  });
  expect(result.presence.leadAgent?.taskTitle).toBe("Fix bug");
  expect(result.presence.leadAgent?.workspaceId).toBe("local::a");
  expect(result.sessions[0]?.totalTokens).toBe(123);
  expect(calls.filter((call) => call.method === "agents.list")).toHaveLength(2);
  expect(calls.find((call) => call.method === "agents.list")?.params).toEqual({
    workspaceId: "a",
  });
  expect(
    calls.find((call) => call.method === "workspace.list")?.params,
  ).toEqual({
    includeStatus: true,
  });
  expect(result.presence.coverage).toBe("complete");
});

test("reports truncation and failed reads instead of hiding them", async () => {
  const logs: string[] = [];
  const { host } = fakeHost({
    workspaces: {
      workspaces: [
        {
          id: "a",
          name: "alpha",
          path: "/a",
          hostId: "ssh:dev",
          kind: "worktree",
        },
      ],
      truncated: true,
      statusTruncated: true,
    },
    agentsByWorkspace: {},
    failWorkspaces: ["a"],
    log: logs,
  });
  const result = await readGlobalPresence(host);
  expect(result.presence.coverage).toBe("partial");
  expect(result.presence.coverageNotes).toContain("workspace-list-truncated");
  expect(result.presence.coverageNotes).toContain("workspace-status-truncated");
  expect(result.presence.coverageNotes).toContain("agent-read-failed");
  expect(logs.join(" ")).toContain("offline host");
});

test("older hosts skip global agent reads instead of guessing an identity", async () => {
  const { host, calls } = fakeHost({
    minor: 6,
    workspaces: {
      workspaces: [
        {
          id: "a",
          name: "alpha",
          path: "/a",
          hostId: "local",
          kind: "worktree",
        },
      ],
      truncated: false,
    },
    agentsByWorkspace: {
      focused: {
        agents: [
          {
            terminalId: "t",
            agent: "codex",
            state: "working",
            stateStartedAt: 1,
          },
        ],
      },
    },
  });
  const result = await readGlobalPresence(host);
  expect(result.presence.coverageNotes).toContain(
    "agent-workspace-filter-unsupported",
  );
  expect(result.presence.counts.agents).toBe(0);
  expect(calls.find((call) => call.method === "agents.list")).toBeUndefined();
  expect(
    calls.find((call) => call.method === "workspace.list")?.params,
  ).toEqual({});
});
test("missing public methods never throw and leave coverage explicit", async () => {
  const { host } = fakeHost({ methods: [] });
  const result = await readGlobalPresence(host);
  expect(result.presence.counts.agents).toBe(0);
  expect(result.presence.coverageNotes).toContain("workspace-list-unsupported");
  expect(result.presence.coverageNotes).toContain(
    "session-history-unsupported",
  );
  expect(result.sessionsAvailable).toBe(false);
});
