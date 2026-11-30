import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  assertReleaseFiles,
  git,
  readJson,
  repository,
  version,
} from "./release-plan.mjs";
import { assertMergedPlan } from "./release-guard.mjs";
import { releaseOptions } from "./release-options.mjs";
import { pluginCommand } from "./orca-cli.mjs";

function trustedMain() {
  assert.equal(
    process.versions.bun,
    undefined,
    "Release tooling must run in Node",
  );
  assert.equal(
    process.env.GITHUB_EVENT_NAME,
    "workflow_dispatch",
    "Release operations require a maintainer dispatch",
  );
  assert.equal(
    process.env.GITHUB_REF,
    "refs/heads/main",
    "Release operations must run on main",
  );
  assert.equal(process.env.GITHUB_REPOSITORY, repository);
  assert.equal(git("branch", "--show-current"), "main");
  const head = git("rev-parse", "HEAD");
  assert.equal(
    head,
    process.env.GITHUB_SHA,
    "Workflow checkout differs from the dispatched commit",
  );
  assert.equal(
    git("ls-remote", "origin", "refs/heads/main").split(/\s/)[0],
    head,
    "Main advanced; start a new dispatch",
  );
  assert.equal(
    git("status", "--porcelain", "--untracked-files=no"),
    "",
    "Tracked files must be clean",
  );
  return head;
}

function stableTags() {
  return git("tag", "--list", "v[0-9]*")
    .split("\n")
    .filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
}

async function engine(options) {
  const { default: semanticRelease } = await import("semantic-release");
  return semanticRelease(options, {
    cwd: process.cwd(),
    env: process.env,
    stdout: process.stderr,
    stderr: process.stderr,
  });
}

async function output(values) {
  if (process.env.GITHUB_OUTPUT) {
    for (const [key, value] of Object.entries(values))
      await appendFile(process.env.GITHUB_OUTPUT, key + "=" + value + "\n");
  }
  console.log(JSON.stringify(values));
}

async function prepareRelease() {
  const baseSha = trustedMain();
  git("fetch", "origin", "--tags", "--prune");
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const bootstrap = stableTags().length === 0;
  const previousChangelog = await readFile("CHANGELOG.md", "utf8");
  let candidate;
  if (bootstrap) {
    candidate = {
      version: "0.0.1",
      notes: previousChangelog.replace(/^# Changelog\s+/, "").trim(),
    };
  } else {
    const result = await engine({ ...releaseOptions(date), dryRun: true });
    assert.ok(
      result && "nextRelease" in result,
      "No releasable changes since the previous tag",
    );
    candidate = {
      ...result.nextRelease,
      previousTag: result.lastRelease.gitTag,
    };
  }
  version(candidate.version);
  const plan = {
    bootstrap,
    version: candidate.version,
    previousTag: candidate.previousTag || null,
    baseSha,
    date,
    notes: candidate.notes.trim(),
  };
  const notes = bootstrap
    ? "# Changelog\n\n" + plan.notes + "\n"
    : "# Changelog\n\n" +
      plan.notes +
      "\n\n" +
      previousChangelog.replace(/^# Changelog\s+/, "");
  for (const path of ["package.json", "orca-plugin.json"]) {
    const value = await readJson(path);
    value.version = plan.version;
    await writeFile(path, JSON.stringify(value, null, 2) + "\n");
  }
  await mkdir(".release", { recursive: true });
  await writeFile(".release/plan.json", JSON.stringify(plan, null, 2) + "\n");
  await writeFile("CHANGELOG.md", notes);
  assertReleaseFiles(
    plan,
    await readJson("package.json"),
    await readJson("orca-plugin.json"),
    notes,
    plan.version,
  );
  const body = [
    `Prepare **${plan.version}** from ` + "`" + baseSha + "`.",
    "",
    "Review the synchronized versions, changelog, and release plan. After CI passes, squash-merge with the PR title. Then manually run Publish release with this expected version.",
    "",
    plan.notes,
  ].join("\n");
  await writeFile(join(process.env.RUNNER_TEMP, "release-pr.md"), body + "\n");
  await output({
    version: plan.version,
    branch: `release/v${plan.version}-${baseSha.substring(0, 10)}`,
  });
}

async function requireCi(head) {
  const runs = JSON.parse(
    execFileSync(
      "gh",
      [
        "api",
        `repos/${repository}/actions/workflows/ci.yml/runs?head_sha=${head}&event=push&status=completed&per_page=20`,
      ],
      { encoding: "utf8" },
    ),
  );
  assert.ok(
    runs.workflow_runs?.some(
      (run) =>
        run.head_sha === head &&
        run.head_branch === "main" &&
        run.conclusion === "success",
    ),
    "CI has not passed on the exact main commit",
  );
}

async function publishRelease() {
  const head = trustedMain();
  const expected = version(process.env.EXPECTED_VERSION);
  await requireCi(head);
  git("fetch", "origin", "--tags", "--prune");
  assert.equal(
    git("tag", "--list", "v" + expected),
    "",
    "Version tag already exists; use catalog verification instead",
  );
  const plan = await readJson(".release/plan.json");
  assertReleaseFiles(
    plan,
    await readJson("package.json"),
    await readJson("orca-plugin.json"),
    await readFile("CHANGELOG.md", "utf8"),
    expected,
  );
  await assertMergedPlan(plan);
  const validated = await pluginCommand("validate");
  assert.equal(validated.valid, true);
  const receipt = await pluginCommand("release-entry");
  assert.equal(receipt.pluginKey, "xirothedev.discord-rpc");
  assert.equal(receipt.entry.version, expected);
  assert.equal(receipt.entry.commit, head);
  await writeFile(
    join(process.env.RUNNER_TEMP, "orca-release.json"),
    JSON.stringify(receipt, null, 2) + "\n",
  );
  // All publication checks belong before either path creates a discoverable version tag.
  if (plan.bootstrap) {
    assert.deepEqual(
      stableTags(),
      [],
      "Bootstrap is only permitted before the first published tag",
    );
    assert.equal(expected, "0.0.1");
    assert.equal(
      git("ls-remote", "origin", "refs/heads/main").split(/\s/)[0],
      head,
    );
    git("tag", "-a", "v0.0.1", "-m", "Release 0.0.1");
    git("push", "origin", "refs/tags/v0.0.1");
  } else {
    const result = await engine(releaseOptions(plan.date, true));
    assert.ok(result && "nextRelease" in result, "No release was produced");
  }
  await output({ version: expected, commit: head });
}

const command = process.argv[2];
assert.ok(
  command === "prepare" || command === "publish",
  "Use prepare or publish",
);
if (command === "prepare") await prepareRelease();
else await publishRelease();
