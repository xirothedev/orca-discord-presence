import { expect, test } from "bun:test";
import { readFile, readdir } from "node:fs/promises";

const dir = new URL("../workflows/", import.meta.url);
const files = (await readdir(dir))
  .filter((name) => name.endsWith(".yml"))
  .sort();
const expected = {
  "_checks.yml": 2,
  "_verify.yml": 1,
  "ci.yml": 4,
  "pr-hygiene.yml": 1,
  "prepare-release.yml": 1,
  "publish-release.yml": 2,
  "secret-scan.yml": 1,
  "verify-release.yml": 1,
};
const sources = await Promise.all(
  files.map(async (name) => ({
    name,
    source: await readFile(new URL(name, dir), "utf8"),
  })),
);
const workflows = sources.map((item) => ({
  ...item,
  data: Bun.YAML.parse(item.source),
}));
const byName = (name) => workflows.find((item) => item.name === name).data;

test("every workflow keeps explicit permissions, concurrency, job counts, and time bounds", () => {
  expect(files).toEqual(Object.keys(expected).sort());
  let runners = 0;
  for (const { name, data } of workflows) {
    expect(data.permissions).toEqual({ contents: "read" });
    expect(data.concurrency.group).toBeTruthy();
    expect(Object.keys(data.jobs).length).toBe(expected[name]);
    for (const job of Object.values(data.jobs)) {
      if (job["runs-on"]) {
        runners += 1;
        expect(job["timeout-minutes"]).toBeGreaterThan(0);
        expect(job["timeout-minutes"]).toBeLessThanOrEqual(75);
      }
    }
  }
  expect(runners).toBe(8);
});

test("all downloaded actions are immutable and annotated", async () => {
  const composite = await readFile(
    new URL("../actions/setup-toolchain/action.yml", import.meta.url),
    "utf8",
  );
  const lock = await readFile(
    new URL("../workflows/actions.lock", import.meta.url),
    "utf8",
  );
  for (const source of [...sources.map((item) => item.source), composite]) {
    for (const line of source
      .split("\n")
      .filter((item) => /^\s*-?\s*uses:/.test(item))) {
      if (line.includes("uses: ./") || line.includes("uses: $/")) continue;
      // Cross-repo reusable workflow calls are not covered by the lockfile.
      if (line.includes("/.github/workflows/")) continue;
      const ref = line
        .trim()
        .replace(/^-?\s*uses: /, "")
        .split(" # ")[0];
      const [locator, version] = ref.split("@");
      expect(version).toMatch(/^\S+$/);
      expect(lock).toContain(
        `'${locator.split("/").slice(0, 2).join("/")}@${version}'`,
      );
    }
  }
});

test("CI covers three real platform lanes and the minimum/current Orca loader", () => {
  const matrix =
    byName("_checks.yml").jobs["test-runtime"].strategy.matrix.include;
  expect(new Set(matrix.map((item) => item.os))).toEqual(
    new Set(["ubuntu-24.04", "windows-2025", "macos-15"]),
  );
  expect(new Set(matrix.map((item) => item.orca))).toEqual(
    new Set(["minimum", "current"]),
  );
  expect(matrix.every((item) => item.node.startsWith("24."))).toBe(true);
  const ci = byName("ci.yml");
  expect(ci.jobs.changes.steps[0].uses).toBeUndefined();
  expect(ci.jobs["ci-success"].needs).toEqual(["changes", "checks", "codeql"]);
  expect(ci.jobs["ci-success"].if).toContain("always()");
  expect(ci.jobs["ci-success"].if).toContain("draft != true");
  expect(
    ci.jobs.changes.steps.find((item) => item.id === "filter").with[
      "predicate-quantifier"
    ],
  ).toBe("some-with-excludes");
});

test("release publication stays manual, serialized, guarded, and followed by exact verification", () => {
  for (const name of ["prepare-release.yml", "publish-release.yml"]) {
    const workflow = byName(name);
    expect(Object.keys(workflow.on)).toEqual(["workflow_dispatch"]);
    expect(workflow.concurrency["cancel-in-progress"]).toBe(false);
    expect(workflow.concurrency.queue).toBe("max");
    for (const job of Object.values(workflow.jobs)) {
      expect(job.if).toContain("refs/heads/main");
      expect(job.env?.GH_TOKEN).toBeUndefined();
      expect(job.env?.GITHUB_TOKEN).toBeUndefined();
    }
  }
  const publish = byName("publish-release.yml");
  expect(publish.on.workflow_dispatch.inputs.expected_version.required).toBe(
    true,
  );
  expect(publish.jobs.verify.needs).toBe("publish");
  expect(publish.jobs.verify.uses).toBe("./.github/workflows/_verify.yml");
  const verify = byName("_verify.yml").jobs.verify;
  expect(verify.steps.find((step) => step.run)?.run).toContain(
    "verify-catalog.mjs",
  );
  expect(verify["timeout-minutes"]).toBe(75);
});
