export type AgentState = "working" | "waiting" | "blocked" | "done";
export type DataCoverage = "complete" | "partial" | "unknown";

export interface PresenceWorkspace {
  id: string;
  hostId: string | null;
  name: string;
  path: string;
  kind: "worktree" | "folder";
  branch?: string | null;
  project?: string | null;
  projectId?: string | null;
  statusState?: string;
  statusUnread?: boolean;
  statusTerminalCount?: number;
  statusLastActivityAt?: number | null;
}

export interface PresenceAgent {
  workspaceId: string;
  hostId: string | null;
  terminalId?: string;
  sessionId?: string;
  agent?: string;
  title?: string;
  taskTitle?: string;
  state: AgentState;
  stateStartedAt: number;
}

export interface PresenceCounts {
  agents: number;
  working: number;
  waiting: number;
  blocked: number;
  done: number;
  engaged: number;
}

export interface PresenceData {
  workspaces: readonly PresenceWorkspace[];
  agents: readonly PresenceAgent[];
  counts: PresenceCounts;
  countsDisplay: Record<keyof PresenceCounts, string>;
  leadAgent?: PresenceAgent;
  coverage: DataCoverage;
  coverageNotes: readonly string[];
  workspaceCount: number;
  hostCount: number;
}

export interface PresenceDataInput {
  workspaces: readonly PresenceWorkspace[];
  agents: readonly PresenceAgent[];
  workspaceTruncated: boolean;
  statusTruncated: boolean;
  failedWorkspaceIds: readonly string[];
  /** Additional host-API limitations supplied by the adapter. */
  coverageNotes?: readonly string[];
}

export const COVERAGE_NOTES = {
  workspaceListTruncated: "workspace-list-truncated",
  workspaceStatusTruncated: "workspace-status-truncated",
  agentReadFailed: "agent-read-failed",
  agentListCapReached: "agent-list-cap-reached",
  workspaceListUnsupported: "workspace-list-unsupported",
  agentListUnsupported: "agent-list-unsupported",
  agentWorkspaceFilterUnsupported: "agent-workspace-filter-unsupported",
  sessionHistoryUnsupported: "session-history-unsupported",
  sessionHistoryReadFailed: "session-history-read-failed",
  noWorkspacesListed: "no-workspaces-listed",
} as const;

const UNSUPPORTED_NOTES: readonly string[] = [
  COVERAGE_NOTES.workspaceListUnsupported,
  COVERAGE_NOTES.agentListUnsupported,
  COVERAGE_NOTES.agentWorkspaceFilterUnsupported,
  COVERAGE_NOTES.sessionHistoryUnsupported,
  COVERAGE_NOTES.sessionHistoryReadFailed,
];

export function qualifyWorkspaceId(
  hostId: string | null | undefined,
  id: string,
): string {
  return (hostId || "local") + "::" + id;
}

export function agentIdentity(
  hostId: string | null | undefined,
  workspaceId: string,
  terminalId?: string,
  sessionId?: string,
  agent?: string,
): string {
  return [
    hostId ?? "",
    workspaceId,
    terminalId ?? sessionId ?? agent ?? "",
  ].join("\u0000");
}

export const AGENT_STATE_RANK: Record<AgentState, number> = {
  working: 0,
  waiting: 1,
  blocked: 2,
  done: 3,
};

export function aggregatePresenceData(input: PresenceDataInput): PresenceData {
  const agents = deduplicateAgents(input.agents);
  const counts: PresenceCounts = {
    agents: agents.length,
    working: countState(agents, "working"),
    waiting: countState(agents, "waiting"),
    blocked: countState(agents, "blocked"),
    done: countState(agents, "done"),
    engaged: agents.filter((agent) => agent.state !== "done").length,
  };
  const coverageNotes = collectCoverageNotes(input, agents);
  const coverage: DataCoverage =
    coverageNotes.length === 0
      ? "complete"
      : coverageNotes.some(
            (note) =>
              UNSUPPORTED_NOTES.includes(note) ||
              note === COVERAGE_NOTES.noWorkspacesListed,
          )
        ? "unknown"
        : "partial";
  const leadAgent = [...agents].sort(compareAgents)[0];
  const countsDisplay = Object.fromEntries(
    Object.entries(counts).map(([key, value]) => [
      key,
      coverage === "unknown" ? "" : (coverage === "partial" ? "~" : "") + value,
    ]),
  ) as Record<keyof PresenceCounts, string>;
  const hosts = new Set(
    input.workspaces.map((workspace) => workspace.hostId).filter(Boolean),
  );
  return {
    workspaces: input.workspaces,
    agents,
    counts,
    countsDisplay,
    ...(leadAgent ? { leadAgent } : {}),
    coverage,
    coverageNotes,
    workspaceCount: input.workspaces.length,
    hostCount: hosts.size,
  };
}

function deduplicateAgents(agents: readonly PresenceAgent[]): PresenceAgent[] {
  const found = new Map<string, PresenceAgent>();
  for (const [index, agent] of agents.entries()) {
    const identity =
      agent.terminalId ??
      agent.sessionId ??
      (agent.agent ?? "agent") + ":" + index;
    const key =
      (agent.hostId ?? "") + "\u0000" + agent.workspaceId + "\u0000" + identity;
    const previous = found.get(key);
    if (!previous || agent.stateStartedAt >= previous.stateStartedAt)
      found.set(key, agent);
  }
  return [...found.values()];
}

function countState(
  agents: readonly PresenceAgent[],
  state: AgentState,
): number {
  return agents.filter((agent) => agent.state === state).length;
}

function collectCoverageNotes(
  input: PresenceDataInput,
  agents: readonly PresenceAgent[],
): string[] {
  const notes: string[] = [];
  if (input.workspaceTruncated)
    notes.push(COVERAGE_NOTES.workspaceListTruncated);
  if (input.statusTruncated)
    notes.push(COVERAGE_NOTES.workspaceStatusTruncated);
  if (input.failedWorkspaceIds.length > 0)
    notes.push(COVERAGE_NOTES.agentReadFailed);
  const countsByWorkspace = new Map<string, number>();
  for (const agent of agents) {
    const key = (agent.hostId ?? "") + "\u0000" + agent.workspaceId;
    countsByWorkspace.set(key, (countsByWorkspace.get(key) ?? 0) + 1);
  }
  if ([...countsByWorkspace.values()].some((count) => count >= 50))
    notes.push(COVERAGE_NOTES.agentListCapReached);
  for (const note of input.coverageNotes ?? [])
    if (!notes.includes(note)) notes.push(note);
  return notes;
}

function compareAgents(left: PresenceAgent, right: PresenceAgent): number {
  const rank = AGENT_STATE_RANK[left.state] - AGENT_STATE_RANK[right.state];
  return rank !== 0 ? rank : right.stateStartedAt - left.stateStartedAt;
}
