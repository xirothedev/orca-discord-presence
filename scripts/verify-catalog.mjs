import assert from "node:assert/strict";
import { appendFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { catalogContains, git, pluginId, version } from "./release-plan.mjs";
import { pluginCommand } from "./orca-cli.mjs";

const expectedVersion = version(process.env.EXPECTED_VERSION);
const receipt = await pluginCommand("release-entry");
assert.equal(receipt.pluginKey, pluginId);
const expected = receipt.entry;
assert.equal(expected.version, expectedVersion);
assert.equal(
  git("rev-parse", `refs/tags/v${expectedVersion}^{commit}`),
  expected.commit,
  "Checkout is not the published release tag",
);
const timeoutSeconds = Number(process.env.CATALOG_TIMEOUT_SECONDS || 4200);
assert.ok(
  Number.isFinite(timeoutSeconds) &&
    timeoutSeconds >= 0 &&
    timeoutSeconds <= 4200,
);
const deadline = Date.now() + timeoutSeconds * 1000;
let found = false;
let lastError = "Version is not listed yet";
do {
  try {
    const response = await fetch(
      `https://raw.githubusercontent.com/stablyai/orca-community-plugins/main/orca-catalog.json?check=${Date.now()}`,
      { signal: AbortSignal.timeout(30_000), cache: "no-store" },
    );
    assert.ok(response.ok, `Catalog request returned HTTP ${response.status}`);
    found = catalogContains(await response.json(), expected);
  } catch (error) {
    // Catalog mismatches are terminal; only network/HTTP failures may recover on a later check.
    if (
      error instanceof assert.AssertionError &&
      !error.message.startsWith("Catalog request")
    )
      throw error;
    lastError = error.message;
  }
  if (found || Date.now() >= deadline) break;
  console.log(
    `Submitted v${expectedVersion}; waiting for Orca catalog verification.`,
  );
  await delay(Math.min(45_000, Math.max(0, deadline - Date.now())));
} while (Date.now() <= deadline);
assert.ok(
  found,
  `Tag v${expectedVersion} was published, but catalog verification is pending/failed: ${lastError}. Preserve the tag and rerun Verify release.`,
);
const summary =
  `Verified Orca deployment: **${pluginId}@${expectedVersion}**, commit ` +
  "`" +
  expected.commit +
  "`, with matching source and content hash.\n";
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY)
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
