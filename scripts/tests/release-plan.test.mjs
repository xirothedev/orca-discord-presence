import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  assertPlanCommit,
  assertReleaseFiles,
  assertVersionOnly,
  catalogContains,
  minimumOrcaRange,
  pluginId,
  repositoryUrl,
  version,
} from "../release-plan.mjs";
import { highFindings, ruleSeverity } from "../check-codeql.mjs";
import { releaseOptions } from "../release-options.mjs";

const base = "a".repeat(40);
const plan = {
  version: "0.0.1",
  bootstrap: true,
  previousTag: null,
  baseSha: base,
  date: "2026-11-30",
  notes: "## 0.0.1\n\nInitial release.",
};
const pkg = { version: "0.0.1" };
const manifest = {
  version: "0.0.1",
  id: "discord-rpc",
  pluginApi: 1,
  engines: { orca: minimumOrcaRange },
};
const changelog = "# Changelog\n\n" + plan.notes + "\n";
const expected = {
  version: "0.0.1",
  commit: "b".repeat(40),
  contentHash: "c".repeat(64),
  execution: "trusted-worker",
  minimumOrca: minimumOrcaRange.substring(2),
};
const catalog = (release = expected) => ({
  plugins: [
    {
      id: pluginId,
      source: { kind: "git", url: repositoryUrl },
      releases: [release],
    },
  ],
});

test("release validation accepts the actual plugin manifest and rejects compatibility drift", async () => {
  const actual = JSON.parse(
    await readFile(new URL("../../orca-plugin.json", import.meta.url), "utf8"),
  );
  assertReleaseFiles(plan, pkg, actual, changelog, "0.0.1");
  assert.throws(() =>
    assertReleaseFiles(
      plan,
      pkg,
      { ...actual, engines: { orca: ">=1.4.248" } },
      changelog,
      "0.0.1",
    ),
  );
});

test("release approval rejects malformed, mismatched and synthetic version inputs", () => {
  for (const input of [
    "v0.0.1",
    "0.0.0",
    "01.0.1",
    "0.0.1-beta.1",
    "0.0.1\n",
    "0.0.1;exit 0",
  ])
    assert.throws(() => version(input));
  assertReleaseFiles(plan, pkg, manifest, changelog, "0.0.1");
  assert.throws(
    () =>
      assertReleaseFiles(
        plan,
        { version: "0.0.2" },
        manifest,
        changelog,
        "0.0.1",
      ),
    /Package version/,
  );
  assert.throws(
    () =>
      assertReleaseFiles(
        plan,
        pkg,
        manifest,
        changelog.replace("Initial", "Different"),
        "0.0.1",
      ),
    /Approved notes/,
  );
  assert.throws(() =>
    assertReleaseFiles(
      plan,
      pkg,
      { ...manifest, engines: { orca: ">=1.4.282" } },
      changelog,
      "0.0.1",
    ),
  );
});

test("a release PR must be based on the analyzed commit and only contain release metadata", () => {
  assertPlanCommit(
    plan,
    expected.commit,
    [base],
    [".release/plan.json", "CHANGELOG.md"],
  );
  assert.throws(
    () =>
      assertPlanCommit(
        plan,
        expected.commit,
        ["d".repeat(40)],
        [".release/plan.json"],
      ),
    /Stale/,
  );
  assert.throws(
    () => assertPlanCommit(plan, expected.commit, [base], ["src/index.ts"]),
    /Unexpected/,
  );
  assertVersionOnly(
    { name: "plugin", version: "0.0.1" },
    { name: "plugin", version: "0.0.2" },
  );
  assert.throws(() =>
    assertVersionOnly(
      { version: "0.0.1", scripts: {} },
      { version: "0.0.2", scripts: { prepare: "bad" } },
    ),
  );
});

test("catalog verification waits for absence but rejects wrong bytes, commits, and sources", () => {
  assert.equal(catalogContains({ plugins: [] }, expected), false);
  assert.equal(
    catalogContains(catalog({ ...expected, version: "0.0.2" }), expected),
    false,
  );
  assert.equal(catalogContains(catalog(), expected), true);
  for (const key of ["commit", "contentHash", "execution", "minimumOrca"]) {
    assert.throws(() =>
      catalogContains(catalog({ ...expected, [key]: "different" }), expected),
    );
  }
  const mirrored = catalog({
    ...expected,
    repository: repositoryUrl.replace(/\.git$/, ""),
  });
  mirrored.plugins[0].source.url =
    "https://github.com/stablyai/orca-community-mirror.git";
  assert.equal(catalogContains(mirrored, expected), true);
  mirrored.plugins[0].releases[0].repository =
    "https://github.com/another/plugin";
  assert.throws(() => catalogContains(mirrored, expected), /another source/);
  const foreign = catalog();
  foreign.plugins[0].source.url = "https://example.com/plugin.git";
  assert.throws(
    () => catalogContains(foreign, expected),
    /Unexpected catalog source/,
  );
});

test("release plugins cannot publish npm packages or bypass the pre-tag guard", () => {
  const options = releaseOptions("2026-11-30", true);
  const names = options.plugins.map((entry) =>
    Array.isArray(entry) ? entry[0] : entry,
  );
  assert.ok(names.includes("./scripts/release-guard.mjs"));
  assert.ok(!names.includes("@semantic-release/npm"));
  assert.ok(!names.includes("@semantic-release/git"));
  assert.ok(!names.includes("@semantic-release/changelog"));
  const writer = options.plugins.find(
    (entry) => entry[0] === "@semantic-release/release-notes-generator",
  )[1].writerOpts;
  assert.equal(
    writer.finalizeContext({ date: "2099-01-01" }).date,
    "2026-11-30",
  );
});

test("the CodeQL gate resolves PR-filtered rule severities and fails closed", async () => {
  const output = {
    runs: [
      {
        tool: {
          driver: {
            rules: [
              { id: "js/unsafe", properties: { "security-severity": "8.1" } },
              { id: "js/low", properties: { "security-severity": "3.0" } },
            ],
          },
        },
        results: [{ ruleId: "js/unsafe" }, { ruleId: "js/low" }],
      },
    ],
  };
  assert.deepEqual(await highFindings(output), [{ ruleId: "js/unsafe" }]);
  const diagnostic = {
    runs: [
      {
        tool: { driver: { rules: [] } },
        results: [{ ruleId: "js/diagnostics/successfully-extracted-files" }],
      },
    ],
  };
  assert.deepEqual(await highFindings(diagnostic), []);
  const diagnosticProblem = structuredClone(diagnostic);
  diagnosticProblem.runs[0].results[0].properties = { "github/alertNumber": 1 };
  await assert.rejects(() => highFindings(diagnosticProblem), /diagnostics/);
  const prFiltered = {
    runs: [
      {
        tool: { driver: { rules: [] } },
        results: [
          { ruleId: "js/http-to-file-access" },
          { ruleId: "js/file-access-to-http" },
        ],
      },
    ],
  };
  assert.deepEqual(await highFindings(prFiltered), []);
  assert.throws(
    () => ruleSeverity("js/not-a-real-rule"),
    /absent from the pinned severity map/,
  );
  await assert.rejects(() => highFindings({}));
});
