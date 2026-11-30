import { execFile } from "node:child_process";

import type {
  AgentStatusLabel,
  RepoVisibility,
  WorkspaceSnapshot,
} from "./presence-builder.js";

/**
 * Reads Orca through the documented host API only.
 *
 * Verified against host API 1.10 (docs/reference/plugin-host-api.md):
 * - workspace.readContext: focused workspace id, branch, displayName, terminals
 * - workspace.list: path, kind, project, hostId (id here is workspaceListId, not always readContext.workspaceId)
 * - agents.list: focused-workspace agents (omit workspaceId; that param is host API 1.10)
 * - agent.status.changed / workspace.changed: delivered because contributes.events lists them
 *
 * TODO(orca): no method or event exposes the focused editor file as of host API 1.10.
 * editor.save.before is a save hook, not the open file. file_name, file_extension, and lang stay empty.
 * Do not call a guessed method; `orca plugin validate` fails on unknown host.call names.
 *
 * TODO(orca): agents.list / agent.status.changed states are working | blocked | waiting | done.
 * There is no Thinking state. working maps to Running. A future field should be mapped in mapAgentStatus.
 *
 * TODO(orca): git remote, owner, and visibility are not on the host API. Read them with local git
 * only when the workspace is on this machine. SSH / runtime hosts are not readable from the desktop worker.
 */

export interface OrcaHost {
  log(message: string): void;
  api: { major: number; minor: number };
  host: {
    has(method: string): boolean;
    call(method: string, params?: Record<string, unknown>): Promise<unknown>;
  };
}

export interface OrcaWorkspaceContext {
  workspaceId?: string;
  branch: string;
  displayName: string;
  terminals: { id: string; title?: string }[];
}

export interface OrcaWorkspaceRow {
  id: string;
  kind: "worktree" | "folder";
  name: string;
  project?: string | null;
  projectId?: string | null;
  path: string;
  branch: string | null;
  hostId: string | null;
}

export interface OrcaAgentRow {
  terminalId: string | null;
  title: string | null;
  agent: string | null;
  state: "working" | "blocked" | "waiting" | "done";
  stateStartedAt: number;
}

export interface AgentObservation {
  terminalId?: string;
  agent?: string;
  title?: string;
  state: OrcaAgentRow["state"];
  stateStartedAt: number;
}

const AGENT_NAMES: Record<string, string> = {
  claude: "Claude Code",
  "claude-code": "Claude Code",
  codex: "Codex",
  "openai-codex": "Codex",
  cursor: "Cursor",
  gemini: "Gemini",
  aider: "Aider",
  opencode: "OpenCode",
  amp: "Amp",
  pi: "Pi",
};

export function mapAgentStatus(state: string | undefined): AgentStatusLabel {
  switch (state) {
    case "working":
      return "Running";
    case "blocked":
    case "waiting":
      return "Waiting";
    case "thinking":
      return "Thinking";
    case "done":
      return "Idle";
    default:
      return "Idle";
  }
}

export function formatAgentName(
  agent: string | null | undefined,
  title: string | null | undefined,
): string {
  const key = agent?.trim().toLowerCase() ?? "";
  if (key && AGENT_NAMES[key]) return AGENT_NAMES[key];
  if (key)
    return key
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  const trimmedTitle = title?.trim();
  return trimmedTitle || "Agent";
}

const STATE_RANK: Record<OrcaAgentRow["state"], number> = {
  working: 0,
  waiting: 1,
  blocked: 2,
  done: 3,
};

export function pickPrimaryAgent(
  agents: readonly AgentObservation[],
): AgentObservation | undefined {
  return [...agents].sort((left, right) => {
    const rank = STATE_RANK[left.state] - STATE_RANK[right.state];
    return rank !== 0 ? rank : right.stateStartedAt - left.stateStartedAt;
  })[0];
}

export function isLocalWorkspace(
  hostId: string | null | undefined,
  workspacePath: string,
): boolean {
  const path = workspacePath.toLowerCase();
  if (
    path.startsWith("\\\\wsl.localhost\\") ||
    path.startsWith("\\\\wsl$\\") ||
    path.startsWith("//wsl.localhost/")
  ) {
    return false;
  }
  return hostId == null || hostId === "" || hostId === "local";
}

function parseRemoteParts(
  raw: string,
): { host: string; pathName: string } | undefined {
  const scp = /^(?:[^@]+@)?([^:]+):(.+)$/.exec(raw);
  if (
    raw.startsWith("ssh://") ||
    raw.startsWith("https://") ||
    raw.startsWith("http://") ||
    raw.startsWith("git://")
  ) {
    try {
      const url = new URL(raw);
      return { host: url.hostname, pathName: url.pathname.replace(/^\/+/, "") };
    } catch {
      return undefined;
    }
  }
  if (scp?.[1] && scp[2]) return { host: scp[1], pathName: scp[2] };
  return undefined;
}

export function parseGitRemote(raw: string): {
  url: string;
  owner: string;
  repo: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { url: "", owner: "", repo: "" };
  const parsed = parseRemoteParts(trimmed);
  if (!parsed) return { url: "", owner: "", repo: "" };
  const host = parsed.host;
  const pathName = parsed.pathName.replace(/\.git$/, "").replace(/\/+$/, "");
  const parts = pathName.split("/").filter(Boolean);
  const repo = parts.at(-1) ?? "";
  const owner = parts.length > 1 ? (parts[0] ?? "") : "";
  if (!host || !repo) return { url: "", owner: "", repo: "" };
  return { url: `https://${host}/${pathName}`, owner, repo };
}

export async function readOrcaSnapshot(
  host: OrcaHost,
  agents: readonly AgentObservation[],
): Promise<WorkspaceSnapshot> {
  const context = await callHost<OrcaWorkspaceContext | null>(
    host,
    "workspace.readContext",
    {},
  );
  if (!context) {
    return blankSnapshot();
  }
  const listed = await readWorkspaceRow(host, context);
  const path = listed?.path ?? "";
  const local = path !== "" && isLocalWorkspace(listed?.hostId, path);
  const git = local
    ? await readLocalGit(path)
    : { url: "", owner: "", repo: "", branch: "" };
  const primary = pickPrimaryAgent(agents);
  const extraActive = agents.filter((agent) => agent.state !== "done").length;
  const agentName = primary
    ? formatAgentName(primary.agent, primary.title)
    : "";
  const named =
    agentName && extraActive > 1
      ? `${agentName} +${extraActive - 1}`
      : agentName;
  const worktreeName =
    listed?.kind === "worktree" ? listed.name : baseName(path);
  return {
    workspaceName: context.displayName || listed?.name || "",
    worktreeName,
    workspacePath: path,
    gitBranch: context.branch || listed?.branch || git.branch || "",
    gitRepo: listed?.project || git.repo || baseName(path),
    gitOwner: git.owner,
    gitUrl: git.url,
    repoVisibility: "unknown",
    agentName: named,
    agentStatus: mapAgentStatus(primary?.state),
    fileName: "",
    fileExtension: "",
    lang: "",
    hasWorkspace: true,
  };
}

export function workspaceKey(snapshot: WorkspaceSnapshot): string {
  return [
    snapshot.workspacePath,
    snapshot.workspaceName,
    snapshot.gitBranch,
  ].join("\0");
}

async function readWorkspaceRow(
  host: OrcaHost,
  context: OrcaWorkspaceContext,
): Promise<OrcaWorkspaceRow | undefined> {
  const listed = await callHost<{ workspaces: OrcaWorkspaceRow[] }>(
    host,
    "workspace.list",
    {},
  );
  const rows = listed?.workspaces ?? [];
  return (
    rows.find((row) => row.id === context.workspaceId) ??
    rows.find(
      (row) =>
        row.name === context.displayName &&
        (row.branch ?? "") === (context.branch ?? ""),
    ) ??
    rows.find((row) => row.name === context.displayName)
  );
}

async function readLocalGit(
  cwd: string,
): Promise<{ url: string; owner: string; repo: string; branch: string }> {
  const remoteName =
    (await git(cwd, ["remote"]))?.split(/\r?\n/).find(Boolean) ?? "origin";
  const remote = await git(cwd, ["remote", "get-url", remoteName]);
  const parsed = parseGitRemote(remote ?? "");
  const branch = (await git(cwd, ["rev-parse", "--abbrev-ref", "HEAD"])) ?? "";
  const top = await git(cwd, ["rev-parse", "--show-toplevel"]);
  return {
    url: parsed.url,
    owner: parsed.owner,
    repo: parsed.repo || baseName(top ?? ""),
    branch: branch === "HEAD" ? "" : branch,
  };
}

function git(cwd: string, args: string[]): Promise<string | undefined> {
  return new Promise((resolve) => {
    execFile(
      "git",
      ["-C", cwd, ...args],
      { timeout: 2500, windowsHide: true, maxBuffer: 64 * 1024 },
      (error, stdout) => {
        if (error) resolve(undefined);
        else resolve(stdout.trim() || undefined);
      },
    );
  });
}

async function callHost<T>(
  host: OrcaHost,
  method: string,
  params: Record<string, unknown>,
): Promise<T | null> {
  if (!host.host.has(method)) return null;
  try {
    return (await host.host.call(method, params)) as T;
  } catch (error) {
    host.log(
      `${method} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}

function baseName(value: string): string {
  return value.split(/[\\/]/).filter(Boolean).at(-1) ?? "";
}

function blankSnapshot(): WorkspaceSnapshot {
  return {
    workspaceName: "",
    worktreeName: "",
    workspacePath: "",
    gitBranch: "",
    gitRepo: "",
    gitOwner: "",
    gitUrl: "",
    repoVisibility: "unknown" satisfies RepoVisibility,
    agentName: "",
    agentStatus: "Idle",
    fileName: "",
    fileExtension: "",
    lang: "",
    hasWorkspace: false,
  };
}
