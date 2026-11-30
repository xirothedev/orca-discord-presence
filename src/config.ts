import type { ActivityTypeName, StatusDisplayName } from "./activity-fields.js";
import { parseActivityType, parseStatusDisplay } from "./activity-fields.js";
import { parseHarnessImages } from "./harness-images.js";

/**
 * Plugin settings. Orca's manifest schema only allows string, number, integer,
 * and boolean, so list settings are newline-separated strings and parsed here
 * into `string[]`.
 */

export const PLACEHOLDER_CLIENT_ID = "123456789012345678";
export const MIN_IDLE_TIMEOUT_SECONDS = 30;
export const MAX_IDLE_TIMEOUT_SECONDS = 86_400;

export type IdleAction = "show_idle" | "clear";

export interface PluginConfig {
  enabled: boolean;
  clientId: string;
  appName: string;
  detailsTemplate: string;
  stateTemplate: string;
  largeImage: string;
  largeImageText: string;
  smallImage: string;
  smallImageText: string;
  showWorkspaceName: boolean;
  showGitBranch: boolean;
  showAgentStatus: boolean;
  showRepoButton: boolean;
  buttonLabel: string;
  buttonUrl: string;
  ignoredWorkspaces: string[];
  suppressPrivateRepos: boolean;
  publicRepoAllowlist: string[];
  idleTimeoutSeconds: number;
  idleAction: IdleAction;
  idleDetailsTemplate: string;
  idleStateTemplate: string;
  idleLargeImage: string;
  resetTimestampOnWorkspaceChange: boolean;
  activityType: ActivityTypeName;
  statusDisplayType: StatusDisplayName;
  text1: string;
  text2: string;
  text3: string;
  harnessImages: Record<string, string>;
}

export const defaultConfig: PluginConfig = {
  enabled: true,
  clientId: PLACEHOLDER_CLIENT_ID,
  appName: "Orca",
  detailsTemplate: "Working on {workspace}",
  stateTemplate: "Branch: {git_branch} • {agent_name} ({agent_status})",
  largeImage: "",
  largeImageText: "{app_name}",
  smallImage: "",
  smallImageText: "{agent_name} ({agent_status})",
  showWorkspaceName: true,
  showGitBranch: true,
  showAgentStatus: true,
  showRepoButton: true,
  buttonLabel: "",
  buttonUrl: "",
  ignoredWorkspaces: [],
  suppressPrivateRepos: true,
  publicRepoAllowlist: [],
  idleTimeoutSeconds: 300,
  idleAction: "show_idle",
  idleDetailsTemplate: "Idle",
  idleStateTemplate: "{app_name}",
  idleLargeImage: "",
  resetTimestampOnWorkspaceChange: false,
  activityType: "playing",
  statusDisplayType: "name",
  text1: "",
  text2: "",
  text3: "",
  harnessImages: {},
};

export function parseList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value !== "string") return [];
  return value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function serializeList(values: readonly string[]): string {
  return values
    .map((value) => value.trim())
    .filter(Boolean)
    .join("\n");
}

function booleanSetting(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function stringSetting(
  value: unknown,
  fallback: string,
  maxLength: number,
): string {
  if (typeof value !== "string") return fallback;
  return value.slice(0, maxLength);
}

function integerSetting(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

export function parseConfig(
  settings: Record<string, unknown> | null | undefined,
): PluginConfig {
  const source = settings ?? {};
  const idleAction =
    source.idleAction === "clear" || source.idleAction === "show_idle"
      ? source.idleAction
      : defaultConfig.idleAction;
  return {
    enabled: booleanSetting(source.enabled, defaultConfig.enabled),
    clientId:
      stringSetting(source.clientId, defaultConfig.clientId, 32).trim() ||
      defaultConfig.clientId,
    appName:
      stringSetting(source.appName, defaultConfig.appName, 64).trim() ||
      defaultConfig.appName,
    detailsTemplate: stringSetting(
      source.detailsTemplate,
      defaultConfig.detailsTemplate,
      256,
    ),
    stateTemplate: stringSetting(
      source.stateTemplate,
      defaultConfig.stateTemplate,
      256,
    ),
    largeImage: stringSetting(
      source.largeImage,
      defaultConfig.largeImage,
      512,
    ).trim(),
    largeImageText: stringSetting(
      source.largeImageText,
      defaultConfig.largeImageText,
      256,
    ),
    smallImage: stringSetting(
      source.smallImage,
      defaultConfig.smallImage,
      512,
    ).trim(),
    smallImageText: stringSetting(
      source.smallImageText,
      defaultConfig.smallImageText,
      256,
    ),
    showWorkspaceName: booleanSetting(
      source.showWorkspaceName,
      defaultConfig.showWorkspaceName,
    ),
    showGitBranch: booleanSetting(
      source.showGitBranch,
      defaultConfig.showGitBranch,
    ),
    showAgentStatus: booleanSetting(
      source.showAgentStatus,
      defaultConfig.showAgentStatus,
    ),
    showRepoButton: booleanSetting(
      source.showRepoButton,
      defaultConfig.showRepoButton,
    ),
    buttonLabel: stringSetting(
      source.buttonLabel,
      defaultConfig.buttonLabel,
      32,
    ).trim(),
    buttonUrl: stringSetting(
      source.buttonUrl,
      defaultConfig.buttonUrl,
      512,
    ).trim(),
    ignoredWorkspaces: parseList(source.ignoredWorkspaces),
    suppressPrivateRepos: booleanSetting(
      source.suppressPrivateRepos,
      defaultConfig.suppressPrivateRepos,
    ),
    publicRepoAllowlist: parseList(source.publicRepoAllowlist),
    idleTimeoutSeconds: integerSetting(
      source.idleTimeoutSeconds,
      defaultConfig.idleTimeoutSeconds,
      MIN_IDLE_TIMEOUT_SECONDS,
      MAX_IDLE_TIMEOUT_SECONDS,
    ),
    idleAction,
    idleDetailsTemplate: stringSetting(
      source.idleDetailsTemplate,
      defaultConfig.idleDetailsTemplate,
      256,
    ),
    idleStateTemplate: stringSetting(
      source.idleStateTemplate,
      defaultConfig.idleStateTemplate,
      256,
    ),
    idleLargeImage: stringSetting(
      source.idleLargeImage,
      defaultConfig.idleLargeImage,
      512,
    ).trim(),
    resetTimestampOnWorkspaceChange: booleanSetting(
      source.resetTimestampOnWorkspaceChange,
      defaultConfig.resetTimestampOnWorkspaceChange,
    ),
    activityType: parseActivityType(source.activityType),
    statusDisplayType: parseStatusDisplay(source.statusDisplayType),
    text1: stringSetting(source.text1, defaultConfig.text1, 128),
    text2: stringSetting(source.text2, defaultConfig.text2, 128),
    text3: stringSetting(source.text3, defaultConfig.text3, 128),
    harnessImages: parseHarnessImages(source.harnessImages),
  };
}

export function isPlaceholderClientId(clientId: string): boolean {
  return clientId.trim() === PLACEHOLDER_CLIENT_ID || clientId.trim() === "";
}
