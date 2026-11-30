import { expect, test } from "bun:test";

import { defaultConfig } from "../src/config.js";
import { readGlobalPresence } from "../src/global-adapter.js";
import { aggregatePresenceData } from "../src/global-presence.js";
import { buildPreview, emptyPreview } from "../src/runtime-preview.js";
import { buildStatusBarState } from "../src/runtime-status.js";
import { emptySnapshot } from "../src/presence-types.js";
import type { OrcaHost } from "../src/orca-adapter.js";

test("status bar text follows connection state and coverage", () => {
  expect(
    buildStatusBarState({
      mode: "on",
      connection: "connected",
      coverage: "partial",
      notes: "workspace-list-truncated",
      period: "week",
    }),
  ).toEqual({
    text: "RPC on",
    icon: "activity",
    tone: "success",
    tooltip:
      "Orca Discord RPC · Discord connected · partial data coverage · workspace-list-truncated · Period: week",
  });
  expect(
    buildStatusBarState({
      mode: "on",
      connection: "disconnected",
      coverage: "unknown",
      notes: "",
      period: "session",
    }).text,
  ).toBe("RPC offline");
});

test("preview helpers build one payload for the panel and worker", async () => {
  const host: OrcaHost = {
    api: { major: 1, minor: 10 },
    log: () => undefined,
    host: {
      has: () => false,
      call: async () => ({}),
    },
  };
  const global = await readGlobalPresence(host);
  const preview = buildPreview({
    config: defaultConfig,
    global,
    snapshot: emptySnapshot(),
    connection: "connected",
    activity: null,
    suppressed: true,
    reason: "disabled",
  });
  expect(preview.connection).toBe("connected");
  expect(preview.reason).toBe("disabled");
  expect(preview.variables).toEqual(
    expect.any(Object) as Record<string, string>,
  );
  expect(emptyPreview(defaultConfig, "disconnected").activity).toBeNull();
  expect(
    aggregatePresenceData({
      workspaces: [],
      agents: [],
      workspaceTruncated: false,
      statusTruncated: false,
      failedWorkspaceIds: [],
    }).coverage,
  ).toBe("complete");
});
