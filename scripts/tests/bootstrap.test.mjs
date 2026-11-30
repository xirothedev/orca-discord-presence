import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { minimumOrcaRange } from "../release-plan.mjs";

const entry = fileURLToPath(new URL("../release.mjs", import.meta.url));

test("bootstrap prepares a real 0.0.1 release PR without creating tags, and PR events cannot publish", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "release-check-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const remote = join(root, "remote.git");
  const work = join(root, "work");
  await mkdir(work);
  const names = [
    "PATH",
    "HOME",
    "USERPROFILE",
    "SystemRoot",
    "TEMP",
    "TMP",
    "TMPDIR",
  ];
  const env = Object.fromEntries(
    names
      .filter((name) => process.env[name] !== undefined)
      .map((name) => [name, process.env[name]]),
  );
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: work,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  git("init", "--bare", "-b", "main", remote);
  git("init", "-b", "main");
  git("config", "user.name", "CI Test");
  git("config", "user.email", "ci-test@example.invalid");
  const pkg = { name: "test-plugin", version: "0.0.1", private: true };
  const manifest = {
    id: "discord-rpc",
    version: "0.0.1",
    pluginApi: 1,
    engines: { orca: minimumOrcaRange },
  };
  await writeFile(join(work, "package.json"), JSON.stringify(pkg) + "\n");
  await writeFile(
    join(work, "orca-plugin.json"),
    JSON.stringify(manifest) + "\n",
  );
  await writeFile(
    join(work, "CHANGELOG.md"),
    "# Changelog\n\n## 0.0.1\n\nInitial release.\n",
  );
  git("add", ".");
  git("-c", "commit.gpgsign=false", "commit", "-m", "feat: initial plugin");
  git("remote", "add", "origin", remote);
  git("push", "-u", "origin", "main");
  const sha = git("rev-parse", "HEAD");
  Object.assign(env, {
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_REF: "refs/heads/main",
    GITHUB_REPOSITORY: "xirothedev/orca-discord-presence",
    GITHUB_SHA: sha,
    RUNNER_TEMP: root,
  });
  execFileSync(process.execPath, [entry, "prepare"], {
    cwd: work,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const plan = JSON.parse(
    await readFile(join(work, ".release", "plan.json"), "utf8"),
  );
  assert.equal(plan.version, "0.0.1");
  assert.equal(plan.bootstrap, true);
  assert.equal(plan.baseSha, sha);
  assert.equal(plan.previousTag, null);
  assert.equal(
    JSON.parse(await readFile(join(work, "orca-plugin.json"), "utf8")).version,
    "0.0.1",
  );
  assert.equal(git("tag", "--list"), "");
  assert.throws(
    () =>
      execFileSync(process.execPath, [entry, "publish"], {
        cwd: work,
        env: {
          ...env,
          GITHUB_EVENT_NAME: "pull_request",
          EXPECTED_VERSION: "0.0.1",
        },
        stdio: ["ignore", "pipe", "pipe"],
      }),
    (error) =>
      error.status !== 0 &&
      error.stderr.toString().includes("maintainer dispatch"),
  );
  assert.equal(git("tag", "--list"), "");
});
