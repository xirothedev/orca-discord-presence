import type { PluginConfig } from "./config.js";
import type { WorkspaceSnapshot } from "./presence-types.js";
import { DISCORD_EMPTY, type TemplateContext } from "./template-engine.js";

const text = (value: string | undefined): string => value?.trim() ?? "";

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
  const counts = [
    [snapshot.workingCount, "working"],
    [snapshot.waitingCount, "waiting"],
    [snapshot.blockedCount, "blocked"],
  ].filter(([value]) => text(value));
  return {
    app_name: fallback(config.appName, "Orca"),
    agent_name: snapshot.agentName.trim(),
    agent_status: config.showAgentStatus
      ? snapshot.agentStatus || "Idle"
      : hidden,
    agent_summary:
      counts.map(([value, label]) => `${text(value)} ${label}`).join(" · ") ||
      "Agent activity unavailable",
    working_count: text(snapshot.workingCount),
    dashboard_count: text(snapshot.dashboardCount),
    token_total: text(snapshot.tokenTotal),
    token_total_short: text(snapshot.tokenTotal),
    agent_count: text(snapshot.agentCount),
    waiting_count: text(snapshot.waitingCount),
    blocked_count: text(snapshot.blockedCount),
    done_count: text(snapshot.doneCount),
    engaged_count: text(snapshot.engagedCount),
    workspace_count: text(snapshot.workspaceCount),
    host_count: text(snapshot.hostCount),
    coverage: text(snapshot.coverage),
    coverage_note: text(snapshot.coverageNote),
    lead_agent: fallback(snapshot.leadAgent, "No agent"),
    lead_agent_status: fallback(snapshot.leadAgentStatus, "Idle"),
    lead_agent_task: text(snapshot.leadAgentTask),
    lead_agent_title: text(snapshot.leadAgentTitle),
    lead_agent_terminal: text(snapshot.leadAgentTerminal),
    lead_agent_session_id: text(snapshot.leadAgentSessionId),
    lead_agent_started_at: text(snapshot.leadAgentStartedAt),
    lead_workspace: showWorkspace
      ? fallback(snapshot.leadWorkspace, "unknown")
      : hidden,
    lead_workspace_id: text(snapshot.leadWorkspaceId),
    lead_workspace_path: text(snapshot.leadWorkspacePath),
    lead_workspace_branch: showBranch
      ? text(snapshot.leadWorkspaceBranch)
      : hidden,
    lead_workspace_host: text(snapshot.leadWorkspaceHost),
    lead_workspace_kind: text(snapshot.leadWorkspaceKind),
    lead_workspace_project: text(snapshot.leadWorkspaceProject),
    lead_workspace_project_id: text(snapshot.leadWorkspaceProjectId),
    lead_workspace_status: text(snapshot.leadWorkspaceStatus),
    lead_workspace_unread: text(snapshot.leadWorkspaceUnread),
    lead_workspace_terminals: text(snapshot.leadWorkspaceTerminals),
    lead_workspace_last_activity: text(snapshot.leadWorkspaceLastActivity),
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
    period_label: text(snapshot.periodLabel),
    work_time: text(snapshot.workTime),
    work_time_hours: text(snapshot.workTimeHours),
    sessions_completed: text(snapshot.sessionsCompleted),
    agents_used: text(snapshot.agentsUsed),
    workspaces_used: text(snapshot.workspacesUsed),
    history_coverage: text(snapshot.historyCoverage),
    history_note: text(snapshot.historyNote),
    recent_session_title: text(snapshot.recentSessionTitle),
    recent_session_agent: text(snapshot.recentSessionAgent),
    recent_session_workspace: text(snapshot.recentSessionWorkspace),
    recent_session_branch: text(snapshot.recentSessionBranch),
    recent_session_tokens: text(snapshot.recentSessionTokens),
    recent_session_tokens_short: text(snapshot.recentSessionTokens),
    recent_session_id: text(snapshot.recentSessionId),
    recent_session_host: text(snapshot.recentSessionHost),
    recent_session_created_at: text(snapshot.recentSessionCreatedAt),
    recent_session_running: text(snapshot.recentSessionRunning),
    recent_session_updated_at: text(snapshot.recentSessionUpdatedAt),
    recent_session_message_count: text(snapshot.recentSessionMessageCount),
    text_1: config.text1,
    text_2: config.text2,
    text_3: config.text3,
    empty: DISCORD_EMPTY,
  };
}
