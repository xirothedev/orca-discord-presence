import { expect, test } from "bun:test";

import { DISCORD_EMPTY, renderTemplate } from "../src/template-engine.js";

test("replaces presence variables and leaves surrounding text", () => {
  const rendered = renderTemplate(
    "Working on {workspace} · {agent_name} ({agent_status})",
    {
      workspace: "billing",
      agent_name: "Claude Code",
      agent_status: "Running",
    },
  );
  expect(rendered).toBe("Working on billing · Claude Code (Running)");
});

test("{empty} is a Discord-safe blank, not a normal space", () => {
  expect(renderTemplate("[{empty}]", {})).toBe(`[${DISCORD_EMPTY}]`);
  expect(DISCORD_EMPTY.trim()).not.toBe("");
  expect(renderTemplate("{empty}", { empty: "nope" })).toBe(DISCORD_EMPTY);
});

test("lang, Lang, and LANG are distinct variables", () => {
  const rendered = renderTemplate("{lang}|{Lang}|{LANG}", {
    lang: "typescript",
    Lang: "Typescript",
    LANG: "TYPESCRIPT",
  });
  expect(rendered).toBe("typescript|Typescript|TYPESCRIPT");
});

test("missing and unknown variables fall back to an empty string", () => {
  expect(renderTemplate("{file_name}-{not_a_variable}", {})).toBe("-");
});
