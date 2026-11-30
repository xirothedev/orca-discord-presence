import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { encodeFrame, FrameParser, IPC_OP } from "../src/discord-ipc.ts";

export async function until(predicate, timeout = 2500) {
  const deadline = Date.now() + timeout;
  while (!predicate()) {
    if (Date.now() >= deadline)
      throw new Error("Timed out waiting for Discord IPC behavior");
    await delay(5);
  }
}

export async function discordServer(t, { ready = true } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "rpc-"));
  const endpoint =
    process.platform === "win32"
      ? `\\\\.\\pipe\\orca-ci-${randomUUID()}`
      : join(dir, "s");
  const sockets = new Set();
  const frames = [];
  let connections = 0;
  const server = createServer((socket) => {
    connections += 1;
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(socket));
    const parser = new FrameParser();
    socket.on("data", (chunk) => {
      for (const frame of parser.push(chunk)) {
        frames.push(frame);
        if (ready && frame.op === IPC_OP.HANDSHAKE) {
          const response = encodeFrame(IPC_OP.FRAME, { evt: "READY" });
          socket.write(response.subarray(0, 3));
          socket.write(response.subarray(3));
        }
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(endpoint, resolve);
  });
  t.after(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });
  return {
    endpoint,
    frames,
    sockets,
    get connections() {
      return connections;
    },
  };
}
