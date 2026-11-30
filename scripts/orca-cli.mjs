import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmod, mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkedDownload, pins } from "./orca-assets.mjs";

export async function orcaCli() {
  assert.equal(
    process.platform,
    "linux",
    "Offline Orca validation uses the Linux server package",
  );
  assert.equal(process.arch, "x64");
  const base =
    process.env.RUNNER_TEMP || process.env.ORCA_ASSET_CACHE || tmpdir();
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(join(base, "orca-validator-"));
  await chmod(root, 0o700);
  const archive = await checkedDownload(
    pins.server.url,
    join(root, "server.tar.gz"),
    pins.server.sha256,
  );
  execFileSync("tar", [
    "--extract",
    "--gzip",
    "--file",
    archive,
    "--directory",
    root,
    "--no-same-owner",
  ]);
  return join(
    root,
    `orca-server-${pins.server.version}-linux-x64`,
    "bin",
    "orca-ide",
  );
}

export async function pluginCommand(command) {
  const cli = await orcaCli();
  const names = ["PATH", "HOME", "TEMP", "TMP", "TMPDIR", "XDG_RUNTIME_DIR"];
  const env = Object.fromEntries(
    names
      .filter((name) => process.env[name] !== undefined)
      .map((name) => [name, process.env[name]]),
  );
  const value = JSON.parse(
    execFileSync(cli, ["plugin", command, ".", "--json"], {
      encoding: "utf8",
      env,
      maxBuffer: 1024 * 1024,
    }),
  );
  assert.equal(value.ok, true, "Orca command failed");
  return value.result;
}

if (process.argv[1]?.endsWith("/orca-cli.mjs")) {
  const result = await pluginCommand(process.argv[2] || "validate");
  if (process.argv[2] !== "release-entry")
    assert.equal(result.valid, true, "Plugin manifest is invalid");
  console.log(JSON.stringify(result, null, 2));
}
