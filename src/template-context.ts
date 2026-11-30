import type { PluginConfig } from "./config.js";
import type { WorkspaceSnapshot } from "./presence-types.js";
import { DISCORD_EMPTY, type TemplateContext } from "./template-engine.js";

function fallback(value: string | undefined, missing: string): string {
  const trimmed = (value ?? "").trim();
  return trimmed || missing;
}

export function buildTemplateContext(
  config: PluginConfig,
  snapshot: WorkspaceSnapshot,
): TemplateContext {
  const hidden = "Hidden";
  const lang = snapshot.lang.trim();
  const showWorkspace = config.showWorkspaceName;
  const showBranch = config.showGitBranch;
  return {
    app_name: fallback(config.appName, "Orca"),
    agent_name: snapshot.agentName.trim(),
    agent_status: config.showAgentStatus
      ? snapshot.agentStatus || "Idle"
      : hidden,
    working_count: snapshot.workingCount?.trim() ?? "",
    dashboard_count: snapshot.dashboardCount?.trim() ?? "",
    token_total: snapshot.tokenTotal?.trim() ?? "",
    token_total_short: snapshot.tokenTotal?.trim() ?? "",
    agent_count: snapshot.agentCount?.trim() ?? "",
    waiting_count: snapshot.waitingCount?.trim() ?? "",
    blocked_count: snapshot.blockedCount?.trim() ?? "",
    done_count: snapshot.doneCount?.trim() ?? "",
    engaged_count: snapshot.engagedCount?.trim() ?? "",
    workspace_count: snapshot.workspaceCount?.trim() ?? "",
    host_count: snapshot.hostCount?.trim() ?? "",
    coverage: snapshot.coverage?.trim() ?? "",
    coverage_note: snapshot.coverageNote?.trim() ?? "",
    lead_agent: fallback(snapshot.leadAgent, "No agent"),
    lead_agent_status: fallback(snapshot.leadAgentStatus, "Idle"),
    lead_agent_task: snapshot.leadAgentTask?.trim() ?? "",
    lead_agent_title: snapshot.leadAgentTitle?.trim() ?? "",
    lead_agent_terminal: snapshot.leadAgentTerminal?.trim() ?? "",
    lead_agent_session_id: snapshot.leadAgentSessionId?.trim() ?? "",
    lead_agent_started_at: snapshot.leadAgentStartedAt?.trim() ?? "",
    lead_workspace: showWorkspace
      ? fallback(snapshot.leadWorkspace, "unknown")
      : hidden,
    lead_workspace_id: snapshot.leadWorkspaceId?.trim() ?? "",
    lead_workspace_path: snapshot.leadWorkspacePath?.trim() ?? "",
    lead_workspace_branch: showBranch
      ? (snapshot.leadWorkspaceBranch?.trim() ?? "")
      : hidden,
    lead_workspace_host: snapshot.leadWorkspaceHost?.trim() ?? "",
    lead_workspace_kind: snapshot.leadWorkspaceKind?.trim() ?? "",
    lead_workspace_project_id: snapshot.leadWorkspaceProjectId?.trim() ?? "",
    lead_workspace_status: snapshot.leadWorkspaceStatus?.trim() ?? "",
    lead_workspace_unread: snapshot.leadWorkspaceUnread?.trim() ?? "",
    lead_workspace_terminals: snapshot.leadWorkspaceTerminals?.trim() ?? "",
    lead_workspace_last_activity:
      snapshot.leadWorkspaceLastActivity?.trim() ?? "",
    worktree: showWorkspace
      ? fallback(snapshot.worktreeName || snapshot.workspaceName, "unknown")
      : hidden,
    workspace: showWorkspace
      ? fallback(
          snapshot.workspaceName,
          snapshot.hasWorkspace ? "unknown" : "No workspace",
        )
      : hidden,
    git_branch: showBranch ? fallback(snapshot.gitBranch, "unknown") : hidden,
    git_repo: fallback(snapshot.gitRepo, "unknown"),
    git_owner: snapshot.gitOwner.trim(),
    git_url: snapshot.gitUrl.trim(),
    file_name: snapshot.fileName.trim(),
    file_extension: snapshot.fileExtension.trim(),
    lang,
    Lang: lang ? lang.charAt(0).toUpperCase() + lang.slice(1) : "",
    LANG: lang.toUpperCase(),
    period: config.reportingPeriod,
    period_label: snapshot.periodLabel?.trim() ?? "",
    work_time: snapshot.workTime?.trim() ?? "",
    work_time_hours: snapshot.workTimeHours?.trim() ?? "",
    sessions_completed: snapshot.sessionsCompleted?.trim() ?? "",
    agents_used: snapshot.agentsUsed?.trim() ?? "",
    workspaces_used: snapshot.workspacesUsed?.trim() ?? "",
    history_coverage: snapshot.historyCoverage?.trim() ?? "",
    history_note: snapshot.historyNote?.trim() ?? "",
    recent_session_title: snapshot.recentSessionTitle?.trim() ?? "",
    recent_session_agent: snapshot.recentSessionAgent?.trim() ?? "",
    recent_session_workspace: snapshot.recentSessionWorkspace?.trim() ?? "",
    recent_session_branch: snapshot.recentSessionBranch?.trim() ?? "",
    recent_session_tokens: snapshot.recentSessionTokens?.trim() ?? "",
    recent_session_tokens_short: snapshot.recentSessionTokens?.trim() ?? "",
    recent_session_id: snapshot.recentSessionId?.trim() ?? "",
    recent_session_host: snapshot.recentSessionHost?.trim() ?? "",
    recent_session_created_at: snapshot.recentSessionCreatedAt?.trim() ?? "",
    recent_session_running: snapshot.recentSessionRunning?.trim() ?? "",
    recent_session_updated_at: snapshot.recentSessionUpdatedAt?.trim() ?? "",
    recent_session_message_count:
      snapshot.recentSessionMessageCount?.trim() ?? "",
    text_1: config.text1,
    text_2: config.text2,
    text_3: config.text3,
    empty: DISCORD_EMPTY,
  };
}
