import type { PluginConfig } from "./config.js";
import { isValidHttpsGitUrl, matchesAnyPattern } from "./presence-match.js";
import type { AgentStatusLabel, WorkspaceSnapshot } from "./presence-types.js";

export function isIdle(input: {
  nowMs: number;
  lastActivityAtMs: number;
  idleTimeoutSeconds: number;
  agentStatus: AgentStatusLabel;
}): boolean {
  if (
    input.agentStatus === "Running" ||
    input.agentStatus === "Thinking" ||
    input.agentStatus === "Waiting"
  ) {
    return false;
  }
  return (
    input.nowMs - input.lastActivityAtMs >= input.idleTimeoutSeconds * 1000
  );
}

export function resolveSessionStart(input: {
  previousStartedAtMs: number | null;
  previousWorkspaceKey: string | null;
  workspaceKey: string;
  nowMs: number;
  resetOnWorkspaceChange: boolean;
}): number {
  const workspaceChanged =
    input.previousWorkspaceKey !== null &&
    input.previousWorkspaceKey !== input.workspaceKey;
  if (
    input.previousStartedAtMs === null ||
    (input.resetOnWorkspaceChange && workspaceChanged)
  ) {
    return input.nowMs;
  }
  return input.previousStartedAtMs;
}

export function shouldShowRepoButton(
  config: PluginConfig,
  snapshot: WorkspaceSnapshot,
): boolean {
  if (!config.showRepoButton) return false;
  if (!isValidHttpsGitUrl(snapshot.gitUrl)) return false;
  if (!config.suppressPrivateRepos) return true;
  if (snapshot.repoVisibility === "public") return true;
  return matchesAnyPattern(config.publicRepoAllowlist, [
    snapshot.gitUrl,
    snapshot.gitUrl.replace(/\.git$/, ""),
    snapshot.gitOwner && snapshot.gitRepo
      ? `${snapshot.gitOwner}/${snapshot.gitRepo}`
      : "",
    snapshot.gitRepo,
  ]);
}
