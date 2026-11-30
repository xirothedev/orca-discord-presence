import { expect, test } from "bun:test";

import { viewedHarness } from "../src/viewed-harness.js";

test("no focused terminal leaves the viewed harness and its icon empty", () => {
  expect(
    viewedHarness({
      panes: [{ id: "t1", agent: "antigravity", imageKey: "antigravity" }],
    }),
  ).toEqual({ name: "", agentId: "", imageKey: "" });
});

test("a focused harness uses the host agent id and an uploaded asset key", () => {
  expect(
    viewedHarness({
      focusedId: "t1",
      panes: [
        { id: "t1", agent: "antigravity", imageKey: "antigravity" },
        { id: "t2", agent: "codex", imageKey: "codex" },
      ],
    }),
  ).toEqual({
    name: "Antigravity",
    agentId: "antigravity",
    imageKey: "antigravity",
  });
});

test("a title is not a harness, and a logo URL is not an asset key", () => {
  expect(
    viewedHarness({
      focusedId: "shell",
      panes: [
        { id: "shell", title: "zsh", imageKey: "https://cdn.example/zsh.png" },
      ],
    }),
  ).toEqual({ name: "", agentId: "", imageKey: "" });
  expect(
    viewedHarness({
      focusedId: "t1",
      panes: [
        {
          id: "t1",
          agent: "claude",
          imageKey: "https://cdn.example/claude.png",
        },
      ],
    }),
  ).toEqual({ name: "Claude Code", agentId: "claude", imageKey: "" });
});
