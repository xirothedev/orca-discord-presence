import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const pins = JSON.parse(
  await readFile(new URL("../ci/toolchain.json", import.meta.url), "utf8"),
);
export const digest = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");

export async function checkedDownload(url, filename, sha256) {
  try {
    const existing = await readFile(filename);
    if (digest(existing) === sha256) return filename;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const temporary = await mkdtemp(join(dirname(filename), ".download-"));
  await chmod(temporary, 0o700);
  const downloaded = join(temporary, "artifact");
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  assert.ok(response.ok, `Download failed (${response.status}): ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(digest(bytes), sha256, `Checksum mismatch: ${url}`);
  await writeFile(downloaded, bytes, { mode: 0o600, flag: "wx" });
  await rename(downloaded, filename);
  await rm(temporary, { recursive: true, force: true });
  return filename;
}

export async function orcaAssets(label = "current") {
  const pin = pins.orca[label];
  assert.ok(pin, "Unknown Orca compatibility target");
  const base =
    process.env.ORCA_ASSET_CACHE || process.env.RUNNER_TEMP || tmpdir();
  await mkdir(base, { recursive: true });
  const folder = join(await mkdtemp(join(base, "orca-assets-")), label);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await chmod(folder, 0o700);
  await Promise.all(
    Object.entries(pin.files).map(([name, hash]) =>
      checkedDownload(
        `https://raw.githubusercontent.com/stablyai/orca/${pin.commit}/resources/plugins/declarative/${name}`,
        join(folder, name),
        hash,
      ),
    ),
  );
  return folder;
}
