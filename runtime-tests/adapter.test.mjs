import assert from "node:assert/strict";
import { test } from "node:test";
import { mockHost } from "orca/testing";
import { readOrcaSnapshot } from "../src/orca-adapter.ts";

test("workspace and agent calls conform to the real host schemas without probing remote Git", async () => {
  const host = mockHost({
    results: {
      "workspace.readContext": {
        branch: "main",
        displayName: "billing",
        terminals: [],
      },
      "workspace.list": {
        workspaces: [
          {
            id: "folder-1",
            kind: "folder",
            name: "billing",
            path: "/remote/billing",
            branch: "main",
            hostId: "ssh-host",
          },
        ],
        truncated: false,
      },
      "agents.list": {
        agents: [
          {
            terminalId: "term-1",
            title: "Codex",
            agent: "codex",
            state: "working",
            stateStartedAt: 1000,
          },
        ],
      },
    },
  });
  const logs = [];
  const agents = await host.worker.call("agents.list", {});
  const snapshot = await readOrcaSnapshot(
    {
      api: host.worker.api,
      host: host.worker,
      log: (message) => logs.push(message),
    },
    agents.agents,
  );
  assert.equal(snapshot.workspaceName, "billing");
  assert.equal(snapshot.workspacePath, "/remote/billing");
  assert.equal(snapshot.gitBranch, "main");
  assert.equal(snapshot.agentName, "");
  assert.equal(snapshot.agentStatus, "Running");
  assert.equal(snapshot.agentCount, "1");
  assert.equal(snapshot.harnessId, "");
  assert.equal(snapshot.gitUrl, "");
  assert.equal(snapshot.repoVisibility, "unknown");
  assert.deepEqual(host.refusals, []);
  assert.deepEqual(logs, []);
});
