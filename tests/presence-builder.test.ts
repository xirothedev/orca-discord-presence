import { expect, test } from "bun:test";

import { defaultConfig, type PluginConfig } from "../src/config.js";
import {
  buildPresence,
  emptySnapshot,
  resolveSessionStart,
  shouldShowRepoButton,
  type WorkspaceSnapshot,
} from "../src/presence-builder.js";

function snapshot(
  overrides: Partial<WorkspaceSnapshot> = {},
): WorkspaceSnapshot {
  return {
    ...emptySnapshot(),
    workspaceName: "billing",
    worktreeName: "billing-rpc",
    workspacePath: "/work/billing",
    gitBranch: "main",
    gitRepo: "billing",
    gitOwner: "acme",
    gitUrl: "https://github.com/acme/billing",
    repoVisibility: "public",
    agentName: "Claude Code",
    agentStatus: "Running",
    hasWorkspace: true,
    ...overrides,
  };
}

function config(overrides: Partial<PluginConfig> = {}): PluginConfig {
  return { ...defaultConfig, ...overrides };
}

const now = 1_700_000_000_000;

test("default templates fill workspace, branch, and agent", () => {
  const built = buildPresence({
    config: config(),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now - 1000,
    lastActivityAtMs: now,
  });
  expect(built.suppressed).toBe(false);
  expect(built.activity?.details).toBe("Working on billing");
  expect(built.activity?.state).toBe("Branch: main • Claude Code (Running)");
});

test("a suppressed workspace clears presence", () => {
  const built = buildPresence({
    config: config({ ignoredWorkspaces: ["secret-*", "/work/billing"] }),
    snapshot: snapshot({ workspaceName: "secret-client" }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.reason).toBe("ignored");
  expect(built.activity).toBeNull();
});

test("private and unknown remotes hide the repository link unless allowlisted", () => {
  const privateSnap = snapshot({ repoVisibility: "private" });
  expect(shouldShowRepoButton(config(), privateSnap)).toBe(false);
  expect(
    shouldShowRepoButton(config(), snapshot({ repoVisibility: "unknown" })),
  ).toBe(false);
  expect(
    shouldShowRepoButton(config({ suppressPrivateRepos: false }), privateSnap),
  ).toBe(true);
  expect(
    shouldShowRepoButton(
      config({ publicRepoAllowlist: ["acme/billing"] }),
      snapshot({ repoVisibility: "unknown" }),
    ),
  ).toBe(true);
  const built = buildPresence({
    config: config(),
    snapshot: snapshot({ repoVisibility: "private" }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.buttons).toBeUndefined();
});

test("a public https remote shows View Repository, and a bad remote does not", () => {
  const built = buildPresence({
    config: config(),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.buttons).toEqual([
    { label: "View Repository", url: "https://github.com/acme/billing" },
  ]);
  expect(
    shouldShowRepoButton(
      config(),
      snapshot({ gitUrl: "git@github.com:acme/billing.git" }),
    ),
  ).toBe(false);
});

test("missing workspace, branch, and file data fall back without throwing", () => {
  const built = buildPresence({
    config: config({
      detailsTemplate: "{workspace}",
      stateTemplate: "{git_branch}|{file_name}|{lang}",
    }),
    snapshot: snapshot({
      workspaceName: "",
      gitBranch: "",
      fileName: "",
      lang: "",
      hasWorkspace: true,
    }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.details).toBe("unknown");
  expect(built.activity?.state).toBe("unknown||");
});

test("privacy flags redact workspace, branch, and agent status", () => {
  const built = buildPresence({
    config: config({
      showWorkspaceName: false,
      showGitBranch: false,
      showAgentStatus: false,
    }),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.details).toBe("Working on Hidden");
  expect(built.activity?.state ?? "").toMatch(/Branch: Hidden/);
  expect(built.activity?.state ?? "").toMatch(/\(Hidden\)/);
});

test("idle presence can clear or switch templates, and Running never goes idle", () => {
  const idleInput = {
    snapshot: snapshot({ agentStatus: "Idle" }),
    nowMs: now,
    sessionStartedAtMs: now - 1_000_000,
    lastActivityAtMs: now - 301_000,
  };
  const cleared = buildPresence({
    ...idleInput,
    config: config({ idleAction: "clear" }),
  });
  expect(cleared.reason).toBe("idle-clear");
  const shown = buildPresence({
    ...idleInput,
    config: config({ idleAction: "show_idle" }),
  });
  expect(shown.activity?.details).toBe("Idle");
  expect(shown.idle).toBe(true);
  const running = buildPresence({
    ...idleInput,
    config: config({ idleAction: "clear" }),
    snapshot: snapshot({ agentStatus: "Running" }),
  });
  expect(running.suppressed).toBe(false);
  expect(running.activity?.details).toBe("Working on billing");
});

test("image URLs pass through, asset keys pass through, and junk images are dropped", () => {
  const built = buildPresence({
    config: config({
      largeImage: "https://cdn.example/orca.png",
      smallImage: "orca-small",
      largeImageText: "{app_name}",
    }),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.assets?.large_image).toBe(
    "https://cdn.example/orca.png",
  );
  expect(built.activity?.assets?.small_image).toBe("orca-small");
  const dropped = buildPresence({
    config: config({ largeImage: "not an image" }),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(dropped.activity?.assets?.large_image).toBeUndefined();
});

test("buttons stop at two", () => {
  const built = buildPresence({
    config: config({
      buttonLabel: "Docs",
      buttonUrl: "https://example.com/docs",
    }),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.buttons?.length).toBe(2);
});

test("custom templates show host counts and leave them blank when absent", () => {
  const template = "Working {working_count}/{dashboard_count} {token_total}";
  const missing = buildPresence({
    config: config({ detailsTemplate: template, stateTemplate: "{empty}" }),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(missing.activity?.details).toBe("Working /");
  const sent = buildPresence({
    config: config({ detailsTemplate: template, stateTemplate: "{empty}" }),
    snapshot: snapshot({
      workingCount: "3",
      dashboardCount: "19",
      tokenTotal: "35100000000",
    }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(sent.activity?.details).toBe("Working 3/19 35100000000");
});

test("the shipped details line stays the workspace line", () => {
  expect(defaultConfig.detailsTemplate).toBe("Working on {workspace}");
  const built = buildPresence({
    config: config(),
    snapshot: snapshot({ workingCount: "3", dashboardCount: "19" }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.details).toBe("Working on billing");
});

test("an empty viewed harness stays blank and does not invent a logo", () => {
  const built = buildPresence({
    config: config({
      stateTemplate: "[{agent_name}]",
      smallImage: "https://cdn.example/antigravity.png",
      detailsTemplate: "{empty}",
    }),
    snapshot: snapshot({ agentName: "" }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.state).toBe("[]");
  expect(built.activity?.assets?.small_image).toBeUndefined();
});

test("session start resets only when asked and the workspace changed", () => {
  expect(
    resolveSessionStart({
      previousStartedAtMs: 10,
      previousWorkspaceKey: "a",
      workspaceKey: "b",
      nowMs: 50,
      resetOnWorkspaceChange: false,
    }),
  ).toBe(10);
  expect(
    resolveSessionStart({
      previousStartedAtMs: 10,
      previousWorkspaceKey: "a",
      workspaceKey: "b",
      nowMs: 50,
      resetOnWorkspaceChange: true,
    }),
  ).toBe(50);
});
