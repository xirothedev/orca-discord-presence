import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFile, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { digest, pins } from "./orca-assets.mjs";

assert.equal(
  process.platform,
  "linux",
  "The central quality runner must be Linux",
);
assert.equal(process.arch, "x64", "The pinned Bun binary is Linux x64");
const pkg = JSON.parse(await readFile("package.json", "utf8"));
assert.match(pkg.packageManager, /^bun@\d+\.\d+\.\d+(-canary\.\d{8}\.\d+)?$/);
const prefix = await mkdtemp(
  join(process.env.RUNNER_TEMP || tmpdir(), "orca-bun-"),
);
execFileSync(
  "npm",
  [
    "install",
    "--prefix",
    prefix,
    "--no-audit",
    "--no-fund",
    pkg.packageManager,
  ],
  { stdio: "inherit" },
);
const bin = join(prefix, "node_modules", ".bin", "bun");
assert.equal(
  digest(await readFile(bin)),
  pins.bunLinuxSha256,
  "Bun executable checksum mismatch",
);
assert.equal(
  execFileSync(bin, ["--revision"], { encoding: "utf8" }).trim(),
  pins.bunRevision,
);
const probe = await mkdtemp(
  join(process.env.RUNNER_TEMP || tmpdir(), "orca-bun-probe-"),
);
const help = execFileSync(bin, ["lint", "--help"], {
  cwd: probe,
  encoding: "utf8",
});
assert.match(
  help,
  /--no-script/,
  "Bun lacks native lint: refusing recursive script dispatch",
);
if (process.env.GITHUB_PATH)
  await appendFile(
    process.env.GITHUB_PATH,
    join(prefix, "node_modules", ".bin") + "\n",
  );
console.log(`Verified Bun: ${bin}`);
