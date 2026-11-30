const ASSET_KEY = /^[a-zA-Z0-9_-]{1,64}$/;

/** One `id=key` line per harness. The first valid line for an id wins. */
export function parseHarnessImages(value: unknown): Record<string, string> {
  const lines = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : typeof value === "string"
      ? value.split(/\r?\n/)
      : [];
  const images: Record<string, string> = {};
  for (const line of lines) {
    const split = line.split("=");
    if (split.length !== 2) continue;
    const id = split[0]?.trim().toLowerCase() ?? "";
    const key = split[1]?.trim() ?? "";
    if (!id || !ASSET_KEY.test(key) || images[id]) continue;
    images[id] = key;
  }
  return images;
}

export function harnessImageKey(
  harnessId: string,
  images: Record<string, string>,
): string {
  return images[harnessId.trim().toLowerCase()] ?? "";
}
