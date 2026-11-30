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

test("default templates lead with working count and the Lead agent", () => {
  const built = buildPresence({
    config: config(),
    snapshot: snapshot({
      workingCount: "~3",
      leadAgent: "codex",
      leadAgentStatus: "Running",
    }),
    nowMs: now,
    sessionStartedAtMs: now - 1000,
    lastActivityAtMs: now,
  });
  expect(built.suppressed).toBe(false);
  expect(built.activity?.details).toBe("~3 working");
  expect(built.activity?.state).toBe("codex · Running");
  expect(built.activity?.assets?.small_image).toContain("chatgpt.com");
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
  expect(built.activity?.buttons?.map((button) => button.label)).toEqual([
    "Get Orca",
    "Discord Presence",
  ]);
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
    { label: "Get Orca", url: "https://github.com/stablyai/orca" },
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
      detailsTemplate: "{workspace}",
      stateTemplate: "{git_branch}|{agent_status}",
      showWorkspaceName: false,
      showGitBranch: false,
      showAgentStatus: false,
    }),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.details).toBe("Hidden");
  expect(built.activity?.state ?? "").toBe("Hidden|Hidden");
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
  expect(running.activity?.details).toBe("Agent activity unavailable");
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
  expect(built.activity?.assets?.large_text).toBe("Orca");
  expect(built.activity?.assets?.small_text).toBe("No agent · Idle");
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

test("activity type and the member list field are settings", () => {
  const playing = buildPresence({
    config: config(),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(playing.activity?.type).toBe(0);
  expect(playing.activity?.status_display_type).toBe(0);
  const watching = buildPresence({
    config: config({
      activityType: "watching",
      statusDisplayType: "state",
      stateTemplate: "{agent_count} agents",
    }),
    snapshot: snapshot({ agentCount: "20" }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(watching.activity?.type).toBe(3);
  expect(watching.activity?.status_display_type).toBe(1);
  expect(watching.activity?.state).toBe("20 agents");
});

test("a harness asset key beats the static small image", () => {
  const mapped = buildPresence({
    config: config({
      smallImage: "orca-small",
      harnessImages: { codex: "codex-badge" },
    }),
    snapshot: snapshot({ leadAgent: "codex" }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(mapped.activity?.assets?.small_image).toBe("codex-badge");
  const fallback = buildPresence({
    config: config({
      smallImage: "orca-small",
      harnessImages: { codex: "codex-badge" },
    }),
    snapshot: snapshot({ harnessId: "" }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(fallback.activity?.assets?.small_image).toBe("orca-small");
});

test("user text reaches the card without expanding", () => {
  const built = buildPresence({
    config: config({
      detailsTemplate: "{text_1}",
      stateTemplate: "{empty}",
      text1: "{workspace}",
    }),
    snapshot: snapshot(),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.details).toBe("{workspace}");
});

test("an empty idle large image keeps the active picture", () => {
  const built = buildPresence({
    config: config({
      largeImage: "orca",
      idleLargeImage: "",
      idleTimeoutSeconds: 30,
    }),
    snapshot: snapshot({ agentStatus: "Idle" }),
    nowMs: now,
    sessionStartedAtMs: now - 60_000,
    lastActivityAtMs: now - 60_000,
  });
  expect(built.idle).toBe(true);
  expect(built.activity?.assets?.large_image).toBe("orca");
});

test("the shipped template has no workspace or repository focus", () => {
  expect(defaultConfig.detailsTemplate).toBe("{agent_summary}");
  expect(defaultConfig.stateTemplate).toBe(
    "{lead_agent} · {lead_agent_status}",
  );
  expect(defaultConfig.detailsTemplate).not.toContain("{workspace}");
  expect(defaultConfig.stateTemplate).not.toContain("{git_branch}");
  const built = buildPresence({
    config: config(),
    snapshot: snapshot({
      workingCount: "3",
      leadAgent: "codex",
      leadAgentStatus: "Running",
    }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(built.activity?.details).toBe("3 working");
  expect(built.activity?.state).toBe("codex · Running");
});

test("an explicit image URL is allowed, but a harness URL is not downloaded", () => {
  const userSupplied = buildPresence({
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
  expect(userSupplied.activity?.state).toBe("[]");
  expect(userSupplied.activity?.assets?.small_image).toBe(
    "https://cdn.example/antigravity.png",
  );
  const harnessUrl = buildPresence({
    config: config({
      harnessImages: { codex: "https://cdn.example/codex.png" },
      detailsTemplate: "{empty}",
    }),
    snapshot: snapshot({ harnessId: "codex" }),
    nowMs: now,
    sessionStartedAtMs: now,
    lastActivityAtMs: now,
  });
  expect(harnessUrl.activity?.assets?.small_image).toBeUndefined();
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
