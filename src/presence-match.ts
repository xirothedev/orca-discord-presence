import type { WorkspaceSnapshot } from "./presence-types.js";

export function globMatch(pattern: string, value: string): boolean {
  const trimmed = pattern.trim();
  if (!trimmed || !value) return false;
  const escaped = trimmed
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "*")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`, "i").test(value);
}

export function matchesAnyPattern(
  patterns: readonly string[],
  values: readonly string[],
): boolean {
  const candidates = values.map((value) => value.trim()).filter(Boolean);
  return patterns.some((pattern) =>
    candidates.some((value) => globMatch(pattern, value)),
  );
}

export function isWorkspaceIgnored(
  snapshot: WorkspaceSnapshot,
  patterns: readonly string[],
): boolean {
  const base =
    snapshot.workspacePath.split(/[\\/]/).filter(Boolean).at(-1) ?? "";
  return matchesAnyPattern(patterns, [
    snapshot.workspaceName,
    snapshot.worktreeName,
    snapshot.gitRepo,
    snapshot.workspacePath,
    base,
  ]);
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function isValidHttpsGitUrl(value: string): boolean {
  if (!isValidHttpUrl(value)) return false;
  return new URL(value).protocol === "https:";
}

export function normalizeImage(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (isValidHttpUrl(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) return trimmed;
  return undefined;
}

/** Small image is an uploaded asset key. A URL is a scraped logo, so drop it. */
export function assetKeyOnly(value: string | undefined): string | undefined {
  if (!value || isValidHttpUrl(value)) return undefined;
  return value;
}
