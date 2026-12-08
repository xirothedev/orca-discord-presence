import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import { minimumOrcaRange } from "../release-plan.mjs";

test("the pinned engine calculates, guards, and releases only to a local Git fixture", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "semantic-protocol-"));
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
  await writeFile(
    join(work, "package.json"),
    JSON.stringify({
      name: "test-plugin",
      version: "0.0.1",
      private: true,
      type: "module",
    }),
  );
  await writeFile(join(work, "plugin.txt"), "initial");
  await writeFile(
    join(work, "orca-plugin.json"),
    JSON.stringify({
      id: "discord-rpc",
      version: "0.0.1",
      pluginApi: 1,
      engines: { orca: minimumOrcaRange },
    }),
  );
  await writeFile(
    join(work, "CHANGELOG.md"),
    "# Changelog\n\n## 0.0.1\n\nInitial release.\n",
  );
  git("add", ".");
  git("-c", "commit.gpgsign=false", "commit", "-m", "feat: initial plugin");
  git("tag", "v0.0.1");
  git("remote", "add", "origin", remote);
  git("push", "-u", "origin", "main", "--tags");
  await writeFile(join(work, "plugin.txt"), "fixed");
  git("add", "plugin.txt");
  git(
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-m",
    "fix: restore presence after reconnect",
  );
  git("push", "origin", "main");
  const engineUrl = new URL(
    "../../node_modules/semantic-release/index.js",
    import.meta.url,
  ).href;
  const optionsUrl = new URL("../release-options.mjs", import.meta.url).href;
  const output = join(root, "result.json");
  const runner = join(root, "calculate.mjs");
  const code = [
    "import semanticRelease from " + JSON.stringify(engineUrl) + ";",
    "import { releaseOptions } from " + JSON.stringify(optionsUrl) + ";",
    "import { writeFile } from 'node:fs/promises';",
    "const result = await semanticRelease({ ...releaseOptions('2026-11-30'), repositoryUrl: " +
      JSON.stringify(pathToFileURL(remote).href) +
      ", dryRun: true, ci: false }, { cwd: process.cwd(), env: process.env, stdout: process.stderr, stderr: process.stderr });",
    "await writeFile(" + JSON.stringify(output) + ", JSON.stringify(result));",
  ].join("\n");
  await writeFile(runner, code);
  execFileSync(process.execPath, [fileURLToPath(pathToFileURL(runner))], {
    cwd: work,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30000,
  });
  const result = JSON.parse(await readFile(output, "utf8"));
  assert.equal(result.nextRelease.version, "0.0.2");
  assert.match(result.nextRelease.notes, /restore presence after reconnect/);
  assert.match(result.nextRelease.notes, /2026-11-30/);
  assert.equal(git("tag", "--list"), "v0.0.1");
  assert.equal(git("ls-remote", "--tags", "origin").split("\n").length, 1);
  const baseSha = git("rev-parse", "HEAD");
  const plan = {
    bootstrap: false,
    version: "0.0.2",
    previousTag: "v0.0.1",
    baseSha,
    date: "2026-11-30",
    notes: result.nextRelease.notes.trim(),
  };
  await mkdir(join(work, ".release"));
  await writeFile(join(work, ".release", "plan.json"), JSON.stringify(plan));
  for (const name of ["package.json", "orca-plugin.json"]) {
    const data = JSON.parse(await readFile(join(work, name), "utf8"));
    await writeFile(
      join(work, name),
      JSON.stringify({ ...data, version: "0.0.2" }),
    );
  }
  await writeFile(
    join(work, "CHANGELOG.md"),
    "# Changelog\n\n" + plan.notes + "\n\n## 0.0.1\n\nInitial release.\n",
  );
  git(
    "add",
    ".release/plan.json",
    "package.json",
    "orca-plugin.json",
    "CHANGELOG.md",
  );
  git("-c", "commit.gpgsign=false", "commit", "-m", "chore(release): 0.0.2");
  git("push", "origin", "main");
  const guardPath = fileURLToPath(
    new URL("../release-guard.mjs", import.meta.url),
  );
  const guarded = [
    "import assert from 'node:assert/strict';",
    "import semanticRelease from " + JSON.stringify(engineUrl) + ";",
    "import { releaseOptions } from " + JSON.stringify(optionsUrl) + ";",
    "const repositoryUrl = " + JSON.stringify(pathToFileURL(remote).href) + ";",
    "assert.equal(new URL(repositoryUrl).protocol, 'file:');",
    "const options = { ...releaseOptions('2026-11-30'), repositoryUrl, dryRun: false, ci: false };",
    "options.plugins.push(" + JSON.stringify(guardPath) + ");",
    "const run = () => semanticRelease(options, { cwd: process.cwd(), env: process.env, stdout: process.stderr, stderr: process.stderr });",
    "if (process.env.EXPECTED_VERSION === '0.0.9') { await assert.rejects(run, error => JSON.stringify([error.message, ...(error.errors || []).map(item => item.message)]).includes('Release plan version mismatch')); } else { const released = await run(); assert.equal(released.nextRelease.version, '0.0.2'); }",
  ].join("\n");
  await writeFile(runner, guarded);
  execFileSync(process.execPath, [runner], {
    cwd: work,
    env: { ...env, EXPECTED_VERSION: "0.0.9" },
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30000,
  });
  assert.equal(git("tag", "--list"), "v0.0.1");
  execFileSync(process.execPath, [runner], {
    cwd: work,
    env: { ...env, EXPECTED_VERSION: "0.0.2" },
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30000,
  });
  assert.equal(git("tag", "--list"), "v0.0.1\nv0.0.2");
});
