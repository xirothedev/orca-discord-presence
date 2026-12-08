import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";

import {
  DiscordIpcClient,
  encodeFrame,
  FrameParser,
  type IpcConnectionState,
} from "../src/discord-ipc.js";

async function waitFor(check: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for IPC state");
}

test("status state follows the real IPC handshake and close", async () => {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), "discord-presence-ipc-"),
  );
  const ipcPath = path.join(directory, "discord-ipc-0");
  const sockets: net.Socket[] = [];
  const server = net.createServer((socket) => {
    sockets.push(socket);
    const parser = new FrameParser();
    socket.on("data", (chunk) => {
      const data = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      for (const frame of parser.push(data)) {
        if (frame.op !== 0) continue;
        socket.write(
          encodeFrame(1, {
            cmd: "AUTHORIZE",
            evt: "READY",
            data: { user: { id: "1", username: "test" } },
            nonce: "ready",
          }),
        );
      }
    });
    socket.on("error", () => undefined);
  });
  await new Promise<void>((resolve) => server.listen(ipcPath, () => resolve()));

  const client = new DiscordIpcClient({
    clientId: "123456789012345678",
    candidates: [ipcPath],
  });
  const states: IpcConnectionState[] = [];
  client.onStateChange((state) => states.push(state));
  client.start();
  await waitFor(() => client.getConnectionState() === "connected");
  expect(states).toContain("connecting");
  expect(states.at(-1)).toBe("connected");
  client.start();
  expect(client.getConnectionState()).toBe("connected");

  await client.clearAndClose();
  for (const socket of sockets) socket.destroy();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(directory, { recursive: true, force: true });
  expect(client.getConnectionState()).toBe("disconnected");
});
