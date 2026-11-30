import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  DiscordIpcClient,
  encodeFrame,
  FrameParser,
  IPC_OP,
  listIpcCandidates,
} from "../src/discord-ipc.ts";
import { discordServer, until } from "./discord-server.mjs";

const activity = { details: "Working on billing", state: "main", type: 0 };
const updates = (server) =>
  server.frames.filter((frame) => frame.payload?.cmd === "SET_ACTIVITY");

function clientFor(t, server, options = {}) {
  const client = new DiscordIpcClient({
    clientId: "123000000000000001",
    candidates: [server.endpoint],
    minIntervalMs: 0,
    ...options,
  });
  t.after(() => client.clearAndClose());
  return client;
}

test("frames survive split headers, split UTF-8 payloads, and combined messages", () => {
  const parser = new FrameParser();
  const first = encodeFrame(IPC_OP.FRAME, { text: "Orca • 東京" });
  const second = encodeFrame(IPC_OP.PING, { nonce: "probe" });
  assert.deepEqual(parser.push(first.subarray(0, 6)), []);
  assert.deepEqual(parser.push(first.subarray(6, first.length - 2)), []);
  assert.deepEqual(
    parser.push(Buffer.concat([first.subarray(first.length - 2), second])),
    [
      { op: IPC_OP.FRAME, payload: { text: "Orca • 東京" } },
      { op: IPC_OP.PING, payload: { nonce: "probe" } },
    ],
  );
  const oversized = Buffer.alloc(8);
  oversized.writeUInt32LE(1048577, 4);
  assert.throws(() => new FrameParser().push(oversized), /too large/);
});

test("discovery covers Windows pipes and Linux sandbox socket directories", () => {
  const windows = listIpcCandidates({}, "win32");
  assert.equal(windows.length, 20);
  assert.ok(windows.includes("\\\\.\\pipe\\discord-ipc-0"));
  const linux = listIpcCandidates(
    { XDG_RUNTIME_DIR: "/run/user/1000" },
    "linux",
  );
  assert.ok(
    linux.includes(
      join("/run/user/1000", "app", "com.discordapp.Discord", "discord-ipc-0"),
    ),
  );
  assert.ok(
    linux.includes(join("/run/user/1000", "snap.discord", "discord-ipc-0")),
  );
});

test("handshake, ping, presence coalescing and shutdown use the wire protocol", async (t) => {
  const server = await discordServer(t);
  const client = clientFor(t, server, { minIntervalMs: 100 });
  client.setActivity(activity);
  client.start();
  await until(() => updates(server).length === 1);
  assert.deepEqual(server.frames[0].payload, {
    v: 1,
    client_id: "123000000000000001",
  });
  for (const socket of server.sockets)
    socket.write(encodeFrame(IPC_OP.PING, { nonce: "test" }));
  await until(() => server.frames.some((frame) => frame.op === IPC_OP.PONG));
  assert.deepEqual(
    server.frames.find((frame) => frame.op === IPC_OP.PONG).payload,
    {
      nonce: "test",
    },
  );
  client.setActivity({ ...activity, state: "intermediate" });
  client.setActivity({ ...activity, state: "final" });
  assert.equal(updates(server).length, 1);
  await until(() => updates(server).length === 2);
  assert.equal(updates(server)[1].payload.args.activity.state, "final");
  client.setActivity({ ...activity, state: "final" });
  await client.clearAndClose();
  await until(() =>
    updates(server).some((frame) => frame.payload.args.activity === null),
  );
  assert.equal(
    updates(server).filter((frame) => frame.payload.args.activity !== null)
      .length,
    2,
  );
});

test("an automatic reconnect restores the last presence on the new socket", async (t) => {
  const server = await discordServer(t);
  const client = clientFor(t, server);
  client.setActivity(activity);
  client.start();
  await until(() => updates(server).length === 1);
  for (const socket of server.sockets) socket.destroy();
  await until(
    () => server.connections === 2 && updates(server).length === 2,
    4000,
  );
  assert.deepEqual(updates(server)[1].payload.args.activity, activity);
});

test("disposal during a pending handshake cannot leave a connected client", async (t) => {
  const server = await discordServer(t, { ready: false });
  const client = clientFor(t, server);
  client.start();
  await until(() =>
    server.frames.some((frame) => frame.op === IPC_OP.HANDSHAKE),
  );
  await client.clearAndClose();
  for (const socket of server.sockets)
    socket.write(encodeFrame(IPC_OP.FRAME, { evt: "READY" }));
  await until(() => server.sockets.size === 0);
  client.start();
  await delay(20);
  assert.equal(server.connections, 1);
});
