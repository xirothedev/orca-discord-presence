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

test("the short token total is a glance at the same count", () => {
  expect(
    renderTemplate("{token_total}|{token_total_short}", {
      token_total: "35100000000",
    }),
  ).toBe("35100000000|35.1b");
  expect(renderTemplate("{token_total_short}", { token_total: "12400" })).toBe(
    "12.4k",
  );
  expect(
    renderTemplate("{token_total_short}", { token_total: "220000000" }),
  ).toBe("220m");
  expect(
    renderTemplate("{token_total_short}", { token_total: "1300000000" }),
  ).toBe("1.3b");
  expect(renderTemplate("{token_total_short}", { token_total: "999" })).toBe(
    "999",
  );
  expect(
    renderTemplate("{token_total_short}", { token_total: "1250000000" }),
  ).toBe("1.3b");
  expect(renderTemplate("{token_total_short}", {})).toBe("");
  expect(renderTemplate("{token_total_short}", { token_total: "nope" })).toBe(
    "",
  );
});

test("user text is inserted literally", () => {
  expect(
    renderTemplate("{text_1}", {
      text_1: "{workspace}",
      workspace: "billing",
    }),
  ).toBe("{workspace}");
});

test("credentials stay blocked while host metadata is opt-in", () => {
  const context = {
    secret: "sk-live",
    api_token: "bot-token",
    session_id: "sess_1",
    lead_workspace_path: "/Users/xirothedev/workspace",
    cost: "$1375.36",
    token_total: "12",
  };
  expect(
    renderTemplate(
      "{secret}{api_token}|{session_id} {lead_workspace_path} {cost}|{token_total}",
      context,
    ),
  ).toBe("|sess_1 /Users/xirothedev/workspace $1375.36|12");
});

test("short recent session tokens render from the raw value", () => {
  expect(
    renderTemplate("{recent_session_tokens_short}", {
      recent_session_tokens: "35100000000",
    }),
  ).toBe("35.1b");
});
