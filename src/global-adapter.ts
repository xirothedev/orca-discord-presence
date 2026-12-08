import {
  aggregatePresenceData,
  COVERAGE_NOTES,
  qualifyWorkspaceId,
  type PresenceAgent,
  type PresenceData,
  type PresenceWorkspace,
} from "./global-presence.js";
import type { OrcaHost } from "./orca-adapter.js";

/**
 * Reads every workspace and Agent the documented public worker API exposes.
 * No renderer bridge, usage file, terminal scrape, or external request.
 */

export interface RecentSession {
  sessionId: string;
  agent: string;
  title: string;
  workspaceId: string | null;
  hostId: string;
  branch: string | null;
  createdAt: number | null;
  updatedAt: number;
  messageCount: number;
  totalTokens: number;
  running: boolean;
}

export interface GlobalPresenceSnapshot {
  presence: PresenceData;
  sessions: readonly RecentSession[];
  sessionsTruncated: boolean;
  sessionsAvailable: boolean;
}

interface WorkspaceListRow {
  id: string;
  kind: "worktree" | "folder";
  name: string;
  project?: string | null;
  projectId?: string | null;
  path: string;
  branch: string | null;
  hostId: string | null;
  status?: {
    state: "working" | "permission" | "done" | "active" | "inactive";
    unread: boolean;
    terminalCount: number;
    lastActivityAt: number | null;
  };
}

interface AgentListRow {
  terminalId: string | null;
  title: string | null;
  agent: string | null;
  state: PresenceAgent["state"];
  stateStartedAt: number;
  sessionId?: string | null;
  task?: { title: string } | null;
}

const SESSION_LIMIT = 200;

export function apiAtLeast(host: OrcaHost, minor: number): boolean {
  return (
    typeof host.api === "object" &&
    host.api !== null &&
    (host.api.major > 1 || host.api.minor >= minor)
  );
}

async function callHost<T>(
  host: OrcaHost,
  method: string,
  params?: Record<string, unknown>,
): Promise<T | null> {
  if (!host.host.has(method)) return null;
  try {
    return (await host.host.call(method, params)) as T;
  } catch (error) {
    host.log(
      method +
        " failed: " +
        (error instanceof Error ? error.message : String(error)),
    );
    return null;
  }
}

export async function readGlobalPresence(
  host: OrcaHost,
): Promise<GlobalPresenceSnapshot> {
  const coverageNotes: string[] = [];
  let rows: readonly WorkspaceListRow[] = [];
  let workspaceTruncated = false;
  let statusTruncated = false;

  if (!host.host.has("workspace.list")) {
    coverageNotes.push(COVERAGE_NOTES.workspaceListUnsupported);
  } else {
    const listed = await callHost<{
      workspaces?: WorkspaceListRow[];
      truncated?: boolean;
      statusTruncated?: boolean;
    }>(
      host,
      "workspace.list",
      apiAtLeast(host, 7) ? { includeStatus: true } : {},
    );
    rows = listed?.workspaces ?? [];
    workspaceTruncated = listed?.truncated === true;
    statusTruncated = listed?.statusTruncated === true;
  }

  const workspaces: PresenceWorkspace[] = rows.map((row) => ({
    id: qualifyWorkspaceId(row.hostId, row.id),
    hostId: row.hostId,
    name: row.name,
    path: row.path,
    kind: row.kind,
    ...(row.branch ? { branch: row.branch } : {}),
    ...(row.project ? { project: row.project } : {}),
    ...(row.projectId ? { projectId: row.projectId } : {}),
    ...(row.status
      ? {
          statusState: row.status.state,
          statusUnread: row.status.unread,
          statusTerminalCount: row.status.terminalCount,
          statusLastActivityAt: row.status.lastActivityAt,
        }
      : {}),
  }));

  const agents: PresenceAgent[] = [];
  const failedWorkspaceIds: string[] = [];
  if (rows.length === 0) {
    coverageNotes.push(COVERAGE_NOTES.noWorkspacesListed);
  } else if (!host.host.has("agents.list")) {
    coverageNotes.push(COVERAGE_NOTES.agentListUnsupported);
  } else if (apiAtLeast(host, 10)) {
    for (const row of rows) {
      const workspaceId = qualifyWorkspaceId(row.hostId, row.id);
      const listed = await callHost<{ agents?: AgentListRow[] }>(
        host,
        "agents.list",
        { workspaceId: row.id },
      );
      if (!listed) {
        failedWorkspaceIds.push(workspaceId);
        continue;
      }
      for (const agent of listed.agents ?? []) {
        if (
          agent.state !== "working" &&
          agent.state !== "waiting" &&
          agent.state !== "blocked" &&
          agent.state !== "done"
        )
          continue;
        agents.push({
          workspaceId,
          hostId: row.hostId,
          ...(agent.terminalId ? { terminalId: agent.terminalId } : {}),
          ...(agent.sessionId ? { sessionId: agent.sessionId } : {}),
          ...(agent.agent ? { agent: agent.agent } : {}),
          ...(agent.title ? { title: agent.title } : {}),
          ...(agent.task?.title ? { taskTitle: agent.task.title } : {}),
          state: agent.state,
          stateStartedAt: agent.stateStartedAt,
        });
      }
    }
  } else {
    // Without host API 1.10, agents.list cannot be scoped to a workspace.
    // Do not invent a focused-workspace identity for the result.
    coverageNotes.push(COVERAGE_NOTES.agentWorkspaceFilterUnsupported);
  }

  let sessions: readonly RecentSession[] = [];
  let sessionsTruncated = false;
  let sessionsAvailable = false;
  if (host.host.has("agent.listSessions")) {
    const listed = await callHost<{
      sessions?: RecentSession[];
      truncated?: boolean;
    }>(host, "agent.listSessions", { limit: SESSION_LIMIT });
    if (listed) {
      sessionsAvailable = true;
      sessions = listed.sessions ?? [];
      sessionsTruncated = listed.truncated === true;
    } else {
      coverageNotes.push(COVERAGE_NOTES.sessionHistoryReadFailed);
    }
  } else {
    coverageNotes.push(COVERAGE_NOTES.sessionHistoryUnsupported);
  }

  const presence = aggregatePresenceData({
    workspaces,
    agents,
    workspaceTruncated,
    statusTruncated,
    failedWorkspaceIds,
    coverageNotes,
  });
  return { presence, sessions, sessionsTruncated, sessionsAvailable };
}
