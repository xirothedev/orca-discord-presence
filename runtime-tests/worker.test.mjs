import assert from "node:assert/strict";
import { test } from "node:test";
import { mountWorker, mockHost } from "orca/testing";
import * as workerModule from "../src/index.ts";

test("the manifest worker activates, handles commands, and deactivates cleanly", async (t) => {
  const host = mockHost();
  const worker = await mountWorker(workerModule, { host });
  t.after(() => worker.deactivate());
  assert.ok(worker.logs.some((message) => message.includes("Client ID")));
  assert.ok(
    host.callsOf("statusBar.update").some((params) => params.visible === true),
  );
  assert.equal(
    await worker.command("discordRpc.toggle"),
    "Discord RPC disabled.",
  );
  assert.deepEqual(host.callsOf("settings.set").at(-1), {
    key: "enabled",
    value: false,
  });
  assert.equal(
    await worker.command("discordRpc.toggleWorkspacePrivacy"),
    "No focused workspace to hide.",
  );
  assert.deepEqual(worker.refusals, []);
  await worker.deactivate();
  const count = host.calls.length;
  await assert.rejects(
    () => worker.command("discordRpc.toggle"),
    /registered no/,
  );
  assert.equal(host.calls.length, count);
});
