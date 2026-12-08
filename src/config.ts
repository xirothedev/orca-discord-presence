import type { ActivityTypeName, StatusDisplayName } from "./activity-fields.js";
import { parseActivityType, parseStatusDisplay } from "./activity-fields.js";
import {
  REPORTING_PERIODS,
  type ReportingPeriod,
} from "./reporting-periods.js";
import { parseHarnessImages } from "./harness-images.js";
import { ORCA_IMAGE } from "./agent-images.js";

/**
 * Plugin settings. Orca's manifest schema only allows string, number, integer,
 * and boolean, so list settings are newline-separated strings and parsed here
 * into `string[]`.
 */

export const PLACEHOLDER_CLIENT_ID = "123456789012345678";
export const MIN_IDLE_TIMEOUT_SECONDS = 30;
export const MAX_IDLE_TIMEOUT_SECONDS = 86_400;
export const MAX_CUSTOM_DAYS = 365;

export type IdleAction = "show_idle" | "clear";
export type { ReportingPeriod } from "./reporting-periods.js";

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
  button2Label: string;
  button2Url: string;
  partyId: string;
  partySize: number;
  partyMax: number;
  showAgentParty: boolean;
  endTimestampMinutes: number;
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
  showAgentImages: boolean;
  reportingPeriod: ReportingPeriod;
  customDays: number;
}

export const defaultConfig: PluginConfig = {
  enabled: true,
  clientId: PLACEHOLDER_CLIENT_ID,
  appName: "Orca",
  detailsTemplate: "{agent_summary}",
  stateTemplate: "{lead_agent} · {lead_agent_status}",
  largeImage: ORCA_IMAGE,
  largeImageText: "{app_name}",
  smallImage: "",
  smallImageText: "{lead_agent} · {lead_agent_status}",
  showWorkspaceName: true,
  showGitBranch: true,
  showAgentStatus: true,
  showRepoButton: true,
  buttonLabel: "Get Orca",
  buttonUrl: "https://github.com/stablyai/orca",
  button2Label: "Discord Presence",
  button2Url: "https://github.com/xirothedev/orca-discord-presence",
  partyId: "",
  partySize: 0,
  partyMax: 0,
  showAgentParty: true,
  endTimestampMinutes: 0,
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
  showAgentImages: true,
  reportingPeriod: "session",
  customDays: 7,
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
  const reportingPeriod = REPORTING_PERIODS.includes(
    source.reportingPeriod as ReportingPeriod,
  )
    ? (source.reportingPeriod as ReportingPeriod)
    : defaultConfig.reportingPeriod;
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
    button2Label: stringSetting(
      source.button2Label,
      defaultConfig.button2Label,
      32,
    ).trim(),
    button2Url: stringSetting(
      source.button2Url,
      defaultConfig.button2Url,
      512,
    ).trim(),
    partyId: stringSetting(source.partyId, defaultConfig.partyId, 128).trim(),
    partySize: integerSetting(
      source.partySize,
      defaultConfig.partySize,
      0,
      1000,
    ),
    partyMax: integerSetting(source.partyMax, defaultConfig.partyMax, 0, 1000),
    showAgentParty: booleanSetting(
      source.showAgentParty,
      defaultConfig.showAgentParty,
    ),
    endTimestampMinutes: integerSetting(
      source.endTimestampMinutes,
      defaultConfig.endTimestampMinutes,
      0,
      1440,
    ),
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
    showAgentImages: booleanSetting(
      source.showAgentImages,
      defaultConfig.showAgentImages,
    ),
    reportingPeriod,
    customDays: integerSetting(
      source.customDays,
      defaultConfig.customDays,
      1,
      MAX_CUSTOM_DAYS,
    ),
  };
}

export function isPlaceholderClientId(clientId: string): boolean {
  return clientId.trim() === PLACEHOLDER_CLIENT_ID || clientId.trim() === "";
}
