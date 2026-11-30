import { activityTypeCode, statusDisplayCode } from "./activity-fields.js";
import type { PluginConfig } from "./config.js";
import { harnessImageKey } from "./harness-images.js";
import {
  DISCORD_EMPTY,
  renderTemplate,
  type TemplateContext,
} from "./template-engine.js";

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

export interface PresenceBuildInput {
  config: PluginConfig;
  snapshot: WorkspaceSnapshot;
  nowMs: number;
  sessionStartedAtMs: number;
  lastActivityAtMs: number;
}

const DETAILS_MAX = 128;
const STATE_MAX = 128;
const IMAGE_TEXT_MAX = 128;
const BUTTON_LABEL_MAX = 32;
const BUTTON_URL_MAX = 512;
const MAX_BUTTONS = 2;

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

export function globMatch(pattern: string, value: string): boolean {
  const trimmed = pattern.trim();
  if (!trimmed || !value) return false;
  const escaped = trimmed
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "*")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`, "i").test(value);
}

export function matchesAnyPattern(
  patterns: readonly string[],
  values: readonly string[],
): boolean {
  const candidates = values.map((value) => value.trim()).filter(Boolean);
  return patterns.some((pattern) =>
    candidates.some((value) => globMatch(pattern, value)),
  );
}

export function isWorkspaceIgnored(
  snapshot: WorkspaceSnapshot,
  patterns: readonly string[],
): boolean {
  const base =
    snapshot.workspacePath.split(/[\\/]/).filter(Boolean).at(-1) ?? "";
  return matchesAnyPattern(patterns, [
    snapshot.workspaceName,
    snapshot.worktreeName,
    snapshot.gitRepo,
    snapshot.workspacePath,
    base,
  ]);
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function isValidHttpsGitUrl(value: string): boolean {
  if (!isValidHttpUrl(value)) return false;
  return new URL(value).protocol === "https:";
}

export function normalizeImage(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (isValidHttpUrl(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) return trimmed;
  return undefined;
}

/** Small image is an uploaded asset key. A URL is a scraped logo, so drop it. */
function assetKeyOnly(value: string | undefined): string | undefined {
  if (!value || isValidHttpUrl(value)) return undefined;
  return value;
}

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

function sanitizeText(value: string, max: number): string | undefined {
  const cleaned = value
    .replace(/[\r\n]+/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  if (!cleaned) return undefined;
  const sliced = Array.from(cleaned).slice(0, max).join("");
  if (Array.from(sliced).length < 2) return `${sliced}${DISCORD_EMPTY}`;
  return sliced;
}

function pushButton(
  buttons: DiscordButton[],
  label: string,
  url: string,
): void {
  if (buttons.length >= MAX_BUTTONS) return;
  const renderedLabel = sanitizeText(label, BUTTON_LABEL_MAX);
  const renderedUrl = url.trim();
  if (
    !renderedLabel ||
    !isValidHttpUrl(renderedUrl) ||
    renderedUrl.length > BUTTON_URL_MAX
  )
    return;
  if (buttons.some((button) => button.url === renderedUrl)) return;
  buttons.push({ label: renderedLabel, url: renderedUrl });
}

export function buildPresence(input: PresenceBuildInput): BuiltPresence {
  const { config, snapshot } = input;
  if (!config.enabled) {
    return {
      suppressed: true,
      reason: "disabled",
      idle: false,
      activity: null,
    };
  }
  if (
    snapshot.hasWorkspace &&
    isWorkspaceIgnored(snapshot, config.ignoredWorkspaces)
  ) {
    return { suppressed: true, reason: "ignored", idle: false, activity: null };
  }

  const idle = isIdle({
    nowMs: input.nowMs,
    lastActivityAtMs: input.lastActivityAtMs,
    idleTimeoutSeconds: config.idleTimeoutSeconds,
    agentStatus: snapshot.agentStatus,
  });
  if (idle && config.idleAction === "clear") {
    return {
      suppressed: true,
      reason: "idle-clear",
      idle: true,
      activity: null,
    };
  }

  const context = buildTemplateContext(config, snapshot);
  const detailsTemplate = idle
    ? config.idleDetailsTemplate
    : config.detailsTemplate;
  const stateTemplate = idle ? config.idleStateTemplate : config.stateTemplate;
  const details = sanitizeText(
    renderTemplate(detailsTemplate, context),
    DETAILS_MAX,
  );
  const state = sanitizeText(renderTemplate(stateTemplate, context), STATE_MAX);

  const largeImage = normalizeImage(
    renderTemplate(
      idle && config.idleLargeImage ? config.idleLargeImage : config.largeImage,
      context,
    ),
  );
  const mappedImage = harnessImageKey(
    snapshot.harnessId ?? "",
    config.harnessImages,
  );
  const smallImage = assetKeyOnly(
    normalizeImage(mappedImage || renderTemplate(config.smallImage, context)),
  );
  const largeText = sanitizeText(
    renderTemplate(config.largeImageText, context),
    IMAGE_TEXT_MAX,
  );
  const smallText = sanitizeText(
    renderTemplate(config.smallImageText, context),
    IMAGE_TEXT_MAX,
  );
  const assets =
    largeImage || smallImage || largeText || smallText
      ? {
          ...(largeImage ? { large_image: largeImage } : {}),
          ...(largeText ? { large_text: largeText } : {}),
          ...(smallImage ? { small_image: smallImage } : {}),
          ...(smallText ? { small_text: smallText } : {}),
        }
      : undefined;

  const buttons: DiscordButton[] = [];
  if (shouldShowRepoButton(config, snapshot)) {
    pushButton(buttons, "View Repository", snapshot.gitUrl);
  }
  if (config.buttonLabel && config.buttonUrl) {
    pushButton(
      buttons,
      renderTemplate(config.buttonLabel, context),
      renderTemplate(config.buttonUrl, context),
    );
  }

  const activity: DiscordActivity = {
    type: activityTypeCode(config.activityType),
    status_display_type: statusDisplayCode(config.statusDisplayType),
    ...(details ? { details } : {}),
    ...(state ? { state } : {}),
    timestamps: { start: input.sessionStartedAtMs },
    ...(assets ? { assets } : {}),
    ...(buttons.length > 0 ? { buttons } : {}),
    instance: false,
  };

  return { suppressed: false, idle, activity };
}

export function activityFingerprint(activity: DiscordActivity | null): string {
  return stableStringify(activity);
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value))
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(
    ([a], [b]) => a.localeCompare(b),
  );
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
}
