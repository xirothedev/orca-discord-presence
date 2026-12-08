import { expect, test } from "bun:test";

import { agentImage, ORCA_IMAGE } from "../src/agent-images.js";
import { defaultConfig, parseConfig } from "../src/config.js";
import { buildPresence, emptySnapshot } from "../src/presence-builder.js";
import type { WorkspaceSnapshot } from "../src/presence-types.js";

const agents = [
  "claude",
  "claude-agent-teams",
  "codebuddy",
  "openclaude",
  "codex",
  "devin",
  "ante",
  "trae",
  "muse",
  "dsh",
  "zcode",
  "autohand",
  "opencode",
  "opencode2",
  "mimo-code",
  "pi",
  "omp",
  "prime-agent",
  "qoder",
  "qoder-cn",
  "gemini",
  "antigravity",
  "aider",
  "goose",
  "amp",
  "kilo",
  "kiro",
  "crush",
  "aug",
  "cline",
  "codebuff",
  "freebuff",
  "command-code",
  "continue",
  "cursor",
  "droid",
  "kimi",
  "mistral-vibe",
  "qwen-code",
  "rovo",
  "hermes",
  "openclaw",
  "copilot",
  "grok",
  "jcode",
];

function build(snapshot: Partial<WorkspaceSnapshot>, settings = {}) {
  return buildPresence({
    config: parseConfig(settings),
    snapshot: { ...emptySnapshot(), agentStatus: "Running", ...snapshot },
    nowMs: 10000,
    sessionStartedAtMs: 1000,
    lastActivityAtMs: 10000,
  }).activity;
}

test("all Orca launcher agents resolve to public image URLs", () => {
  for (const agent of agents) {
    expect(agentImage(agent)).toMatch(/^https:\/\//);
  }
  expect(agentImage("opencode2")).toBe(agentImage("opencode"));
  expect(agentImage("unknown-agent")).toBeUndefined();
  expect(agentImage("__proto__")).toBeUndefined();
});

test("the default card shows real counts, Lead agent, images and two links", () => {
  const activity = build({
    coverage: "complete",
    workingCount: "2",
    waitingCount: "1",
    blockedCount: "0",
    agentCount: "4",
    leadAgent: "opencode2",
    leadAgentStatus: "Running",
  });
  expect(activity?.details).toBe("2 working · 1 waiting · 0 blocked");
  expect(activity?.state).toBe("opencode2 · Running");
  expect(activity?.assets?.large_image).toBe(ORCA_IMAGE);
  expect(activity?.assets?.small_image).toBe(agentImage("opencode2"));
  expect(activity?.party?.size).toEqual([2, 4]);
  expect(activity?.timestamps?.end).toBeUndefined();
  expect(activity?.buttons?.map((button) => button.label)).toEqual([
    "Get Orca",
    "Discord Presence",
  ]);
});

test("partial or unknown counts do not appear as an exact party ratio", () => {
  expect(
    build({ coverage: "partial", workingCount: "~1", agentCount: "~3" })?.party,
  ).toBeUndefined();
  expect(build({ coverage: "unknown" })?.details).toBe(
    "Agent activity unavailable",
  );
  expect(
    build({ coverage: "complete", workingCount: "0", agentCount: "0" })?.party,
  ).toBeUndefined();
});

test("manual party and image choices override or disable automatic defaults", () => {
  const snapshot = {
    coverage: "complete",
    workingCount: "1",
    agentCount: "2",
    leadAgent: "codex",
  };
  expect(
    build(snapshot, { showAgentParty: false, showAgentImages: false })?.party,
  ).toBeUndefined();
  expect(
    build(snapshot, { showAgentImages: false })?.assets?.small_image,
  ).toBeUndefined();
  expect(build(snapshot, { partySize: 3, partyMax: 5 })?.party?.size).toEqual([
    3, 5,
  ]);
  expect(build(snapshot, { smallImage: "custom" })?.assets?.small_image).toBe(
    "custom",
  );
  expect(
    build(snapshot, { harnessImages: "codex=own-codex" })?.assets?.small_image,
  ).toBe("own-codex");
});

test("manifest and runtime defaults agree on the changed fields", async () => {
  const manifest = await Bun.file(
    new URL("../orca-plugin.json", import.meta.url),
  ).json();
  for (const key of [
    "detailsTemplate",
    "largeImage",
    "smallImageText",
    "buttonLabel",
    "buttonUrl",
    "button2Label",
    "button2Url",
    "showAgentImages",
    "showAgentParty",
  ] as const) {
    expect(
      manifest.contributes.settings.find(
        (setting: { key: string }) => setting.key === key,
      )?.default,
    ).toBe(defaultConfig[key]);
  }
});
