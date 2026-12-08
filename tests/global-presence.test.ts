import { expect, test } from "bun:test";

import { aggregatePresenceData } from "../src/global-presence.js";

test("aggregates every reachable workspace and labels unknown coverage", () => {
  const snapshot = aggregatePresenceData({
    workspaces: [
      {
        id: "identity:local-a",
        hostId: "local",
        name: "alpha",
        path: "/a",
        kind: "worktree",
      },
      {
        id: "identity:ssh-b",
        hostId: "ssh:dev",
        name: "beta",
        path: "/b",
        kind: "worktree",
      },
    ],
    agents: [
      {
        workspaceId: "identity:local-a",
        hostId: "local",
        terminalId: "term-a",
        agent: "codex",
        title: "Local work",
        state: "working",
        stateStartedAt: 100,
      },
      {
        workspaceId: "identity:ssh-b",
        hostId: "ssh:dev",
        terminalId: "term-b",
        agent: "claude",
        title: "Remote work",
        state: "waiting",
        stateStartedAt: 200,
      },
      {
        workspaceId: "identity:ssh-b",
        hostId: "ssh:dev",
        terminalId: "term-c",
        agent: "codex",
        title: "Finished task",
        state: "done",
        stateStartedAt: 300,
      },
    ],
    workspaceTruncated: false,
    statusTruncated: false,
    failedWorkspaceIds: [],
  });

  expect(snapshot.counts).toEqual({
    agents: 3,
    working: 1,
    waiting: 1,
    blocked: 0,
    done: 1,
    engaged: 2,
  });
  expect(snapshot.leadAgent?.agent).toBe("codex");
  expect(snapshot.leadAgent?.workspaceId).toBe("identity:local-a");
  expect(snapshot.coverage).toBe("complete");
  expect(snapshot.countsDisplay.working).toBe("1");
});

test("reports partial coverage when workspace or agent reads are incomplete", () => {
  const snapshot = aggregatePresenceData({
    workspaces: [
      {
        id: "folder:a",
        hostId: "local",
        name: "alpha",
        path: "/a",
        kind: "worktree",
      },
    ],
    agents: [],
    workspaceTruncated: true,
    statusTruncated: false,
    failedWorkspaceIds: ["folder:a"],
  });

  expect(snapshot.coverage).toBe("partial");
  expect(snapshot.coverageNotes).toContain("workspace-list-truncated");
  expect(snapshot.coverageNotes).toContain("agent-read-failed");
});

test("lead agent prefers active status, then the most recently changed Agent", () => {
  const snapshot = aggregatePresenceData({
    workspaces: [
      { id: "a", hostId: "local", name: "alpha", path: "/a", kind: "worktree" },
    ],
    agents: [
      {
        workspaceId: "a",
        hostId: "local",
        terminalId: "waiting",
        agent: "claude",
        state: "waiting",
        stateStartedAt: 9_000,
      },
      {
        workspaceId: "a",
        hostId: "local",
        terminalId: "working-old",
        agent: "codex",
        state: "working",
        stateStartedAt: 1_000,
      },
      {
        workspaceId: "a",
        hostId: "local",
        terminalId: "working-new",
        agent: "opencode",
        state: "working",
        stateStartedAt: 2_000,
      },
    ],
    workspaceTruncated: false,
    statusTruncated: false,
    failedWorkspaceIds: [],
  });

  expect(snapshot.leadAgent?.terminalId).toBe("working-new");
});

test("unknown coverage leaves counts blank instead of claiming zero", () => {
  const snapshot = aggregatePresenceData({
    workspaces: [],
    agents: [],
    workspaceTruncated: false,
    statusTruncated: false,
    failedWorkspaceIds: [],
    coverageNotes: ["workspace-list-unsupported"],
  });
  expect(snapshot.coverage).toBe("unknown");
  expect(snapshot.countsDisplay.working).toBe("");
});
