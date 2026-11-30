import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  assertPlanCommit,
  assertReleaseFiles,
  assertVersionOnly,
  git,
  readJson,
} from "./release-plan.mjs";

export async function verifyRelease(
  _config,
  { nextRelease, lastRelease, env },
) {
  const plan = await readJson(".release/plan.json");
  const pkg = await readJson("package.json");
  const manifest = await readJson("orca-plugin.json");
  const changelog = await readFile("CHANGELOG.md", "utf8");
  assertReleaseFiles(plan, pkg, manifest, changelog, env.EXPECTED_VERSION);
  assert.equal(
    plan.bootstrap,
    false,
    "Bootstrap must use its explicit one-time path",
  );
  assert.equal(nextRelease.version, plan.version, "Calculated version drifted");
  assert.equal(
    lastRelease.gitTag,
    plan.previousTag,
    "Previous release drifted",
  );
  await assertMergedPlan(plan);
}

export async function assertMergedPlan(plan) {
  const head = git("rev-parse", "HEAD");
  const parents = git("show", "-s", "--format=%P", "HEAD")
    .split(" ")
    .filter(Boolean);
  const changed = git("diff", "--name-only", plan.baseSha, head)
    .split("\n")
    .filter(Boolean);
  assertPlanCommit(plan, head, parents, changed);
  for (const path of ["package.json", "orca-plugin.json"]) {
    assertVersionOnly(
      JSON.parse(git("show", plan.baseSha + ":" + path)),
      await readJson(path),
    );
  }
}

export async function prepare(_config, { nextRelease }) {
  const plan = await readJson(".release/plan.json");
  assert.equal(
    nextRelease.notes.trim(),
    plan.notes.trim(),
    "Calculated notes differ from the approved release PR",
  );
}
