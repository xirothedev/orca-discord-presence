import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import {
  assertReleaseFiles,
  minimumOrcaRange,
  readJson,
} from "./release-plan.mjs";

const pkg = await readJson("package.json");
const manifest = await readJson("orca-plugin.json");
assert.equal(pkg.version, manifest.version, "Package and Orca versions differ");
assert.equal(manifest.engines.orca, minimumOrcaRange);
assert.equal(manifest.pluginApi, 1);
try {
  await access(".release/plan.json");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  assert.equal(
    pkg.version,
    "0.0.1",
    "Only the unreleased bootstrap may omit a release plan",
  );
  process.exit(0);
}
const plan = await readJson(".release/plan.json");
assertReleaseFiles(
  plan,
  pkg,
  manifest,
  await readFile("CHANGELOG.md", "utf8"),
  pkg.version,
);
if (process.env.GITHUB_EVENT_PATH) {
  const event = await readJson(process.env.GITHUB_EVENT_PATH);
  if (event.pull_request?.head?.ref?.startsWith("release/v")) {
    assert.equal(
      plan.baseSha,
      event.pull_request.base.sha,
      "Release PR is stale; regenerate it against current main",
    );
  }
}
console.log("Release manifests and changelog agree");
