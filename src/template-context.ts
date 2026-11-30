import type { PluginConfig } from "./config.js";
import type { WorkspaceSnapshot } from "./presence-types.js";
import { DISCORD_EMPTY, type TemplateContext } from "./template-engine.js";

function fallback(value: string, missing: string): string {
  const trimmed = value.trim();
  return trimmed || missing;
}

export function buildTemplateContext(
  config: PluginConfig,
  snapshot: WorkspaceSnapshot,
): TemplateContext {
  const hidden = "Hidden";
  const lang = snapshot.lang.trim();
  return {
    app_name: fallback(config.appName, "Orca"),
    agent_name: snapshot.agentName.trim(),
    working_count: snapshot.workingCount?.trim() ?? "",
    dashboard_count: snapshot.dashboardCount?.trim() ?? "",
    token_total: snapshot.tokenTotal?.trim() ?? "",
    agent_count: snapshot.agentCount?.trim() ?? "",
    text_1: config.text1,
    text_2: config.text2,
    text_3: config.text3,
    agent_status: config.showAgentStatus
      ? snapshot.agentStatus || "Idle"
      : hidden,
    worktree: config.showWorkspaceName
      ? fallback(snapshot.worktreeName || snapshot.workspaceName, "unknown")
      : hidden,
    workspace: config.showWorkspaceName
      ? fallback(
          snapshot.workspaceName,
          snapshot.hasWorkspace ? "unknown" : "No workspace",
        )
      : hidden,
    git_branch: config.showGitBranch
      ? fallback(snapshot.gitBranch, "unknown")
      : hidden,
    git_repo: fallback(snapshot.gitRepo, "unknown"),
    git_owner: snapshot.gitOwner.trim(),
    git_url: snapshot.gitUrl.trim(),
    file_name: snapshot.fileName.trim(),
    file_extension: snapshot.fileExtension.trim(),
    lang,
    Lang: lang ? lang.charAt(0).toUpperCase() + lang.slice(1) : "",
    LANG: lang.toUpperCase(),
    empty: DISCORD_EMPTY,
  };
}
