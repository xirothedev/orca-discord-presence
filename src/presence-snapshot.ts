import type { PluginConfig } from "./config.js";
import type { PresenceData } from "./global-presence.js";
import type { HistorySummary } from "./presence-history.js";
import type { WorkspaceSnapshot } from "./presence-types.js";

/** Merges host-API aggregates into the focused snapshot used by templates. */
export function mergeGlobalPresence(
  base: WorkspaceSnapshot,
  presence: PresenceData,
  history: HistorySummary,
  config: PluginConfig,
): WorkspaceSnapshot {
  const display = (value: number): string =>
    presence.coverage === "unknown"
      ? ""
      : (presence.coverage === "partial" ? "~" : "") + value;
  const lead = presence.leadAgent;
  const leadWorkspace = lead
    ? presence.workspaces.find((workspace) => workspace.id === lead.workspaceId)
    : undefined;
  const recent = history.recentSession;
  return {
    ...base,
    workingCount: presence.countsDisplay.working,
    agentCount: presence.countsDisplay.agents,
    waitingCount: presence.countsDisplay.waiting,
    blockedCount: presence.countsDisplay.blocked,
    doneCount: presence.countsDisplay.done,
    engagedCount: presence.countsDisplay.engaged,
    workspaceCount: display(presence.workspaceCount),
    hostCount: display(presence.hostCount),
    coverage: presence.coverage,
    coverageNote: presence.coverageNotes.join(", "),
    ...(lead
      ? {
          // Idle detection uses ADR-0007's four labels; the public variable below does not.
          agentStatus: focusedAgentStatusLabel(lead.state),
          leadAgent: lead.agent ?? "",
          leadAgentStatus: publicStatusLabel(lead.state),
          ...(lead.taskTitle ? { leadAgentTask: lead.taskTitle } : {}),
          ...(lead.title ? { leadAgentTitle: lead.title } : {}),
          ...(lead.terminalId ? { leadAgentTerminal: lead.terminalId } : {}),
          ...(lead.sessionId ? { leadAgentSessionId: lead.sessionId } : {}),
          leadAgentStartedAt: String(lead.stateStartedAt),
        }
      : {}),
    ...(leadWorkspace
      ? {
          leadWorkspace: leadWorkspace.name,
          leadWorkspaceId: leadWorkspace.id,
          leadWorkspacePath: leadWorkspace.path,
          ...(leadWorkspace.branch
            ? { leadWorkspaceBranch: leadWorkspace.branch }
            : {}),
          ...(leadWorkspace.hostId
            ? { leadWorkspaceHost: leadWorkspace.hostId }
            : {}),
          leadWorkspaceKind: leadWorkspace.kind,
          ...(leadWorkspace.project
            ? { leadWorkspaceProject: leadWorkspace.project }
            : {}),
          ...(leadWorkspace.projectId
            ? { leadWorkspaceProjectId: leadWorkspace.projectId }
            : {}),
          ...(leadWorkspace.statusState
            ? { leadWorkspaceStatus: leadWorkspace.statusState }
            : {}),
          ...(leadWorkspace.statusUnread !== undefined
            ? { leadWorkspaceUnread: String(leadWorkspace.statusUnread) }
            : {}),
          ...(leadWorkspace.statusTerminalCount !== undefined
            ? {
                leadWorkspaceTerminals: String(
                  leadWorkspace.statusTerminalCount,
                ),
              }
            : {}),
          ...(leadWorkspace.statusLastActivityAt !== undefined
            ? {
                leadWorkspaceLastActivity: String(
                  leadWorkspace.statusLastActivityAt,
                ),
              }
            : {}),
        }
      : {}),
    period: config.reportingPeriod,
    periodLabel: history.periodLabel,
    workTime: history.workTimeDisplay,
    workTimeHours: history.workTimeHours,
    sessionsCompleted: String(history.sessionsCompleted),
    agentsUsed: String(history.agentsUsed),
    workspacesUsed: String(history.workspacesUsed),
    historyCoverage: history.historyCoverage,
    historyNote: history.historyNote,
    ...(recent
      ? {
          recentSessionTitle: recent.title,
          recentSessionAgent: recent.agent,
          recentSessionWorkspace: recent.workspaceId,
          recentSessionHost: recent.hostId,
          recentSessionBranch: recent.branch,
          recentSessionCreatedAt:
            recent.createdAt === null ? "" : String(recent.createdAt),
          recentSessionRunning: String(recent.running),
          recentSessionTokens: String(recent.totalTokens),
          recentSessionId: recent.sessionId,
          recentSessionUpdatedAt: String(recent.updatedAt),
          recentSessionMessageCount: String(recent.messageCount),
        }
      : {}),
  };
}

function publicStatusLabel(state: string): string {
  switch (state) {
    case "working":
      return "Running";
    case "waiting":
      return "Waiting";
    case "blocked":
      return "Blocked";
    default:
      return "Idle";
  }
}

export function focusedAgentStatusLabel(
  state: string,
): import("./presence-types.js").AgentStatusLabel {
  switch (state) {
    case "working":
      return "Running";
    case "waiting":
    case "blocked":
      return "Waiting";
    case "thinking":
      return "Thinking";
    default:
      return "Idle";
  }
}
