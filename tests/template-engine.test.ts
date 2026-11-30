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

test("dashboard counts and token total render only when the host sent them", () => {
  expect(
    renderTemplate("{working_count}/{dashboard_count} {token_total}", {}),
  ).toBe("/ ");
  expect(
    renderTemplate("{working_count}/{dashboard_count} {token_total}", {
      working_count: "3",
      dashboard_count: "19",
      token_total: "35100000000",
    }),
  ).toBe("3/19 35100000000");
});

test("a named secret, path, session id, or cost never becomes text", () => {
  const context = {
    secret: "sk-live",
    session_id: "sess_1",
    path: "/Users/xirothedev/workspace",
    cost: "$1375.36",
    token: "bot-token",
    token_total: "12",
  };
  expect(
    renderTemplate(
      "{secret}{session_id}{path}{cost}{token}|{token_total}",
      context,
    ),
  ).toBe("|12");
});
