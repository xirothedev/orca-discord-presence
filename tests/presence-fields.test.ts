import { expect, test } from "bun:test";

import { defaultConfig, parseConfig } from "../src/config.js";
import { buildPresence } from "../src/presence-builder.js";
import { PRESENCE_VARIABLES } from "../src/presence-variables.js";
import { emptySnapshot } from "../src/presence-types.js";
import { buildTemplateContext } from "../src/template-context.js";
import { renderTemplate } from "../src/template-engine.js";
import { aggregatePresenceData } from "../src/global-presence.js";
import { summarizeHistory } from "../src/presence-history.js";
import { mergeGlobalPresence } from "../src/presence-snapshot.js";

const now = 1_700_000_000_000;

test("the variable catalog matches the template context", () => {
  const context = buildTemplateContext(defaultConfig, emptySnapshot());
  for (const variable of PRESENCE_VARIABLES)
    expect(Object.keys(context)).toContain(variable.key);
});

test("global values, history values, and session metadata reach templates", () => {
  const snapshot = {
    ...emptySnapshot(),
    workingCount: "~2",
    coverage: "partial",
    coverageNote: "workspace-list-truncated",
    leadAgent: "codex",
    leadAgentStatus: "Running",
    leadAgentTask: "Fix the bug",
    leadWorkspacePath: "/work/alpha",
    leadWorkspaceHost: "ssh:dev",
    workTime: "1.5h agent-hours",
    periodLabel: "Last 7 days",
    recentSessionTokens: "35100000000",
  };
  const config = { ...defaultConfig, reportingPeriod: "week" as const };
  const context = buildTemplateContext(config, snapshot);
  expect(
    renderTemplate(
      "{working_count}|{coverage}|{lead_agent}|{lead_agent_task}|{lead_workspace_path}|{work_time}|{period_label}|{recent_session_tokens_short}",
      context,
    ),
  ).toBe(
    "~2|partial|codex|Fix the bug|/work/alpha|1.5h agent-hours|Last 7 days|35.1b",
  );
  expect(renderTemplate("{secret}{api_token}", context)).toBe("");
});

test("history values are available for the selected period", () => {
  const summary = summarizeHistory({
    period: "custom",
    customDays: 3,
    nowMs: now,
    sessionStartedAtMs: now - 1000,
    intervals: [],
    sessions: [],
    sessionsAvailable: false,
    sessionsTruncated: false,
  });
  const context = buildTemplateContext(
    { ...defaultConfig, reportingPeriod: "custom", customDays: 3 },
    {
      ...emptySnapshot(),
      periodLabel: summary.periodLabel,
      historyCoverage: summary.historyCoverage,
    },
  );
  expect(
    renderTemplate("{period}|{period_label}|{history_coverage}", context),
  ).toBe("custom|Last 3 days|unavailable");
  expect(
    parseConfig({ reportingPeriod: "custom", customDays: 9000 }).customDays,
  ).toBe(365);
});

test("party, end timestamp, and two custom buttons use supported fields only", () => {
  const built = buildPresence({
    config: {
      ...defaultConfig,
      showRepoButton: false,
      detailsTemplate: "{empty}",
      stateTemplate: "{empty}",
      buttonLabel: "Docs",
      buttonUrl: "https://example.com/docs",
      button2Label: "Issues",
      button2Url: "https://example.com/issues",
      partyId: "orca-{app_name}",
      partySize: 3,
      partyMax: 5,
      endTimestampMinutes: 10,
    },
    snapshot: emptySnapshot(),
    nowMs: now,
    sessionStartedAtMs: now - 1000,
    lastActivityAtMs: now,
  });
  expect(built.activity?.party).toEqual({ id: "orca-Orca", size: [3, 5] });
  expect(built.activity?.timestamps).toEqual({
    start: now - 1000,
    end: now + 599_000,
  });
  expect(built.activity?.buttons).toEqual([
    { label: "Docs", url: "https://example.com/docs" },
    { label: "Issues", url: "https://example.com/issues" },
  ]);
  expect(JSON.stringify(built.activity)).not.toContain("secret");
});

test("public workspace status fields populate variables without changing idle detection", () => {
  const presence = aggregatePresenceData({
    workspaces: [
      {
        id: "local::a",
        hostId: "local",
        name: "alpha",
        path: "/a",
        kind: "worktree",
        project: "alpha-project",
        statusState: "working",
        statusUnread: true,
        statusTerminalCount: 3,
        statusLastActivityAt: 500,
      },
    ],
    agents: [
      {
        workspaceId: "local::a",
        hostId: "local",
        agent: "codex",
        state: "blocked",
        stateStartedAt: 1,
      },
    ],
    workspaceTruncated: false,
    statusTruncated: false,
    failedWorkspaceIds: [],
  });
  const history = summarizeHistory({
    period: "session",
    customDays: 7,
    nowMs: now,
    sessionStartedAtMs: now - 1000,
    intervals: [],
    sessions: [],
    sessionsAvailable: false,
    sessionsTruncated: false,
  });
  const merged = mergeGlobalPresence(
    { ...emptySnapshot(), agentStatus: "Idle" },
    presence,
    history,
    defaultConfig,
  );
  const context = buildTemplateContext(defaultConfig, merged);
  expect(context.lead_agent_status).toBe("Blocked");
  expect(context.agent_status).toBe("Waiting");
  expect(context.lead_workspace_kind).toBe("worktree");
  expect(context.lead_workspace_project).toBe("alpha-project");
  expect(context.lead_workspace_status).toBe("working");
  expect(context.lead_workspace_unread).toBe("true");
  expect(context.lead_workspace_terminals).toBe("3");
  expect(context.lead_workspace_last_activity).toBe("500");
});

test("the variable catalog, template context, and README stay in sync", async () => {
  const context = buildTemplateContext(defaultConfig, emptySnapshot());
  const catalogKeys = PRESENCE_VARIABLES.map((variable) => variable.key);
  expect([...Object.keys(context)].sort()).toEqual([...catalogKeys].sort());
  const readme = await Bun.file(
    new URL("../README.md", import.meta.url),
  ).text();
  for (const key of catalogKeys) expect(readme).toContain("`{" + key + "}`");
});
