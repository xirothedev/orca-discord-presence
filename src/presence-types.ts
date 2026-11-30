export type IpcConnectionState = "disconnected" | "connecting" | "connected";
export type AgentStatusLabel = "Running" | "Thinking" | "Waiting" | "Idle";
export type RepoVisibility = "public" | "private" | "unknown";
export type SuppressionReason = "disabled" | "ignored" | "idle-clear";

export interface WorkspaceSnapshot {
  /** Host-qualified aggregate and history values; absent when the API cannot supply them. */
  workingCount?: string;
  dashboardCount?: string;
  tokenTotal?: string;
  agentCount?: string;
  waitingCount?: string;
  blockedCount?: string;
  doneCount?: string;
  engagedCount?: string;
  workspaceCount?: string;
  hostCount?: string;
  coverage?: string;
  coverageNote?: string;
  leadAgent?: string;
  leadAgentStatus?: string;
  leadAgentTask?: string;
  leadAgentTitle?: string;
  leadAgentTerminal?: string;
  leadAgentSessionId?: string;
  leadAgentStartedAt?: string;
  leadWorkspace?: string;
  leadWorkspaceId?: string;
  leadWorkspacePath?: string;
  leadWorkspaceBranch?: string;
  leadWorkspaceHost?: string;
  leadWorkspaceKind?: string;
  leadWorkspaceProject?: string;
  leadWorkspaceProjectId?: string;
  leadWorkspaceStatus?: string;
  leadWorkspaceUnread?: string;
  leadWorkspaceTerminals?: string;
  leadWorkspaceLastActivity?: string;
  period?: string;
  periodLabel?: string;
  workTime?: string;
  workTimeHours?: string;
  sessionsCompleted?: string;
  agentsUsed?: string;
  workspacesUsed?: string;
  historyCoverage?: string;
  historyNote?: string;
  recentSessionTitle?: string;
  recentSessionAgent?: string;
  recentSessionWorkspace?: string;
  recentSessionBranch?: string;
  recentSessionTokens?: string;
  recentSessionId?: string;
  recentSessionHost?: string;
  recentSessionCreatedAt?: string;
  recentSessionRunning?: string;
  recentSessionUpdatedAt?: string;
  recentSessionMessageCount?: string;
  harnessId?: string;
  workspaceName: string;
  worktreeName: string;
  workspacePath: string;
  gitBranch: string;
  gitRepo: string;
  gitOwner: string;
  gitUrl: string;
  repoVisibility: RepoVisibility;
  agentName: string;
  agentStatus: AgentStatusLabel;
  fileName: string;
  fileExtension: string;
  lang: string;
  hasWorkspace: boolean;
}

export interface DiscordButton {
  label: string;
  url: string;
}

export interface DiscordActivity {
  type?: number;
  status_display_type?: number;
  details?: string;
  state?: string;
  timestamps?: { start?: number; end?: number };
  assets?: {
    large_image?: string;
    large_text?: string;
    small_image?: string;
    small_text?: string;
  };
  /** Party id and size are cosmetic; no join or spectate secrets are sent. */
  party?: { id?: string; size?: [number, number] };
  buttons?: DiscordButton[];
  instance: false;
}

export interface BuiltPresence {
  suppressed: boolean;
  reason?: SuppressionReason;
  idle: boolean;
  activity: DiscordActivity | null;
}

export function emptySnapshot(): WorkspaceSnapshot {
  return {
    workspaceName: "",
    worktreeName: "",
    workspacePath: "",
    gitBranch: "",
    gitRepo: "",
    gitOwner: "",
    gitUrl: "",
    repoVisibility: "unknown",
    agentName: "",
    agentStatus: "Idle",
    fileName: "",
    fileExtension: "",
    lang: "",
    hasWorkspace: false,
  };
}
