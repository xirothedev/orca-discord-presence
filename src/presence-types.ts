export type AgentStatusLabel = "Running" | "Thinking" | "Waiting" | "Idle";
export type RepoVisibility = "public" | "private" | "unknown";
export type SuppressionReason = "disabled" | "ignored" | "idle-clear";

export interface WorkspaceSnapshot {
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
  workingCount?: string;
  dashboardCount?: string;
  tokenTotal?: string;
  agentCount?: string;
  harnessId?: string;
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
  timestamps?: { start: number };
  assets?: {
    large_image?: string;
    large_text?: string;
    small_image?: string;
    small_text?: string;
  };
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
