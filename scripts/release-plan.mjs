import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { pins } from "./orca-assets.mjs";

export const repository = "xirothedev/orca-discord-presence";
export const pluginId = "xirothedev.discord-rpc";
export const minimumOrcaRange = `>=${pins.orca.minimum.version}`;
export const repositoryUrl = `https://github.com/${repository}.git`;
export const releaseFiles = [
  ".release/plan.json",
  "CHANGELOG.md",
  "orca-plugin.json",
  "package.json",
];
export const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  }).trim();
export const readJson = async (path) =>
  JSON.parse(await readFile(path, "utf8"));

export function version(value) {
  assert.equal(typeof value, "string", "Expected a release version");
  assert.equal(value, value.trim(), "Release version contains whitespace");
  assert.match(
    value,
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,
    "Expected stable X.Y.Z without a v prefix",
  );
  assert.notEqual(
    value,
    "0.0.0",
    "A synthetic baseline must never be published",
  );
  return value;
}

export function assertReleaseFiles(plan, pkg, manifest, changelog, expected) {
  version(expected);
  assert.equal(plan.version, expected, "Release plan version mismatch");
  assert.equal(pkg.version, expected, "Package version mismatch");
  assert.equal(manifest.version, expected, "Orca manifest version mismatch");
  assert.equal(manifest.id, "discord-rpc");
  assert.equal(manifest.pluginApi, 1);
  assert.equal(manifest.engines.orca, minimumOrcaRange);
  assert.match(plan.baseSha, /^[a-f0-9]{40}$/);
  assert.match(plan.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(
    typeof plan.notes === "string" && plan.notes.trim(),
    "Release notes are missing",
  );
  assert.ok(
    changelog.startsWith("# Changelog\n\n" + plan.notes.trim() + "\n"),
    "Approved notes must be the first changelog entry",
  );
  if (plan.bootstrap) {
    assert.equal(expected, "0.0.1");
    assert.equal(plan.previousTag, null);
  } else {
    assert.equal(typeof plan.previousTag, "string");
    assert.ok(plan.previousTag.startsWith("v"));
    version(plan.previousTag.substring(1));
    assert.notEqual(plan.previousTag, "v" + expected);
  }
}

export function assertVersionOnly(before, after) {
  const { version: previous, ...oldFields } = before;
  const { version: current, ...newFields } = after;
  assert.equal(typeof previous, "string");
  assert.equal(typeof current, "string");
  assert.deepEqual(
    newFields,
    oldFields,
    "Release preparation may only change a manifest's version",
  );
}

export function assertPlanCommit(plan, head, parents, changed) {
  assert.match(head, /^[a-f0-9]{40}$/);
  assert.deepEqual(
    parents,
    [plan.baseSha],
    "Stale release plan: regenerate from current main",
  );
  assert.ok(changed.length > 0, "Release plan commit has no changes");
  for (const path of changed)
    assert.ok(
      releaseFiles.includes(path),
      `Unexpected release PR change: ${path}`,
    );
}

export function catalogContains(catalog, expected) {
  assert.ok(Array.isArray(catalog.plugins), "Invalid Orca catalog");
  const plugin = catalog.plugins.find((item) => item.id === pluginId);
  if (!plugin) return false;
  assert.ok(Array.isArray(plugin.releases), "Catalog release list is missing");
  const release = plugin.releases.find(
    (item) => item.version === expected.version,
  );
  if (!release) return false;
  const normalize = (url) =>
    String(url)
      .toLowerCase()
      .replace(/\.git$/, "");
  const ownUrl = normalize(repositoryUrl);
  const sourceUrl = normalize(plugin.source?.url);
  assert.equal(plugin.source?.kind, "git");
  assert.ok(
    sourceUrl === ownUrl ||
      sourceUrl === "https://github.com/stablyai/orca-community-mirror",
    "Unexpected catalog source",
  );
  if (sourceUrl !== ownUrl)
    assert.equal(
      normalize(release.repository),
      ownUrl,
      "Mirror record names another source repository",
    );
  for (const key of [
    "version",
    "commit",
    "contentHash",
    "execution",
    "minimumOrca",
  ]) {
    assert.equal(release[key], expected[key], `Catalog ${key} mismatch`);
  }
  return true;
}
