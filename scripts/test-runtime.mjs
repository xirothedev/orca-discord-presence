import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { orcaAssets } from "./orca-assets.mjs";

const label = process.argv[2] || "current";
assert.equal(process.versions.bun, undefined, "Runtime tests must run in Node");
const assets = await orcaAssets(label);
const files = (await readdir("runtime-tests"))
  .filter((name) => name.endsWith(".test.mjs"))
  .sort();
assert.ok(files.length > 0, "Runtime tests are missing");
const names = [
  "PATH",
  "HOME",
  "USERPROFILE",
  "SystemRoot",
  "COMSPEC",
  "TEMP",
  "TMP",
  "TMPDIR",
  "XDG_RUNTIME_DIR",
];
const env = Object.fromEntries(
  names
    .filter((name) => process.env[name] !== undefined)
    .map((name) => [name, process.env[name]]),
);
env.ORCA_PLUGIN_TEST_ROOT = process.cwd();
const result = spawnSync(
  process.execPath,
  [
    "--enable-source-maps",
    "--import",
    pathToFileURL(join(assets, "orca-test-register.mjs")).href,
    "--test",
    "--test-timeout=20000",
    ...files.map((name) => join("runtime-tests", name)),
  ],
  { env, stdio: "inherit", timeout: 120_000 },
);
if (result.error) throw result.error;
assert.equal(result.signal, null, "Runtime runner was terminated");
process.exitCode = result.status ?? 1;
