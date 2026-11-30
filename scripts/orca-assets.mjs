import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  assert.ok(response.ok, `Download failed (${response.status}): ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(digest(bytes), sha256, `Checksum mismatch: ${url}`);
  await writeFile(filename, bytes);
  return filename;
}

export async function orcaAssets(label = "current") {
  const pin = pins.orca[label];
  assert.ok(pin, "Unknown Orca compatibility target");
  const root =
    process.env.ORCA_ASSET_CACHE ||
    join(process.env.RUNNER_TEMP || tmpdir(), "orca-plugin-assets");
  const folder = join(root, label);
  await mkdir(folder, { recursive: true });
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
