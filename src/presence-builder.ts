import { activityTypeCode, statusDisplayCode } from "./activity-fields.js";
import { agentImage } from "./agent-images.js";
import type { PluginConfig } from "./config.js";
import { harnessImageKey } from "./harness-images.js";
import {
  assetKeyOnly,
  isValidHttpUrl,
  isWorkspaceIgnored,
  normalizeImage,
} from "./presence-match.js";
import { isIdle, shouldShowRepoButton } from "./presence-policy.js";
import type {
  BuiltPresence,
  DiscordActivity,
  DiscordButton,
} from "./presence-types.js";
import { DISCORD_EMPTY, renderTemplate } from "./template-engine.js";
import { buildTemplateContext } from "./template-context.js";

export type {
  AgentStatusLabel,
  BuiltPresence,
  DiscordActivity,
  DiscordButton,
  RepoVisibility,
  SuppressionReason,
  WorkspaceSnapshot,
} from "./presence-types.js";
export { emptySnapshot } from "./presence-types.js";
export {
  isIdle,
  resolveSessionStart,
  shouldShowRepoButton,
} from "./presence-policy.js";

const DETAILS_MAX = 128;
const STATE_MAX = 128;
const IMAGE_TEXT_MAX = 128;
const BUTTON_LABEL_MAX = 32;
const BUTTON_URL_MAX = 512;
const MAX_BUTTONS = 2;

export interface PresenceBuildInput {
  config: PluginConfig;
  snapshot: import("./presence-types.js").WorkspaceSnapshot;
  nowMs: number;
  sessionStartedAtMs: number;
  lastActivityAtMs: number;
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
  ) {
    return;
  }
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
    snapshot.leadAgent ?? "",
    config.harnessImages,
  );
  const smallImage = mappedImage
    ? assetKeyOnly(normalizeImage(mappedImage))
    : (normalizeImage(renderTemplate(config.smallImage, context)) ??
      (config.showAgentImages
        ? agentImage(snapshot.leadAgent ?? "")
        : undefined));
  const largeText = largeImage
    ? sanitizeText(
        renderTemplate(config.largeImageText, context),
        IMAGE_TEXT_MAX,
      )
    : undefined;
  const smallText = smallImage
    ? sanitizeText(
        renderTemplate(config.smallImageText, context),
        IMAGE_TEXT_MAX,
      )
    : undefined;
  const assets =
    largeImage || smallImage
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
  if (config.button2Label && config.button2Url) {
    pushButton(
      buttons,
      renderTemplate(config.button2Label, context),
      renderTemplate(config.button2Url, context),
    );
  }
  const partyId = renderTemplate(config.partyId, context).trim();
  const autoSize =
    config.showAgentParty &&
    snapshot.coverage === "complete" &&
    /^\d+$/.test(snapshot.workingCount ?? "") &&
    /^\d+$/.test(snapshot.agentCount ?? "")
      ? ([Number(snapshot.workingCount), Number(snapshot.agentCount)] as [
          number,
          number,
        ])
      : undefined;
  const validAutoSize =
    autoSize && autoSize[1] > 0 && autoSize[0] <= autoSize[1]
      ? autoSize
      : undefined;
  const party =
    partyId || config.partyMax > 0 || validAutoSize
      ? {
          ...(partyId ? { id: partyId } : {}),
          ...(config.partyMax > 0
            ? {
                size: [
                  Math.min(config.partySize, config.partyMax),
                  config.partyMax,
                ] as [number, number],
              }
            : validAutoSize
              ? { size: validAutoSize }
              : {}),
        }
      : undefined;
  const deadline =
    config.endTimestampMinutes > 0
      ? input.sessionStartedAtMs + config.endTimestampMinutes * 60_000
      : undefined;
  // Keep a stable deadline: a countdown recomputed from the current time would republish every 15s.
  const end =
    deadline !== undefined && deadline > input.nowMs ? deadline : undefined;

  const activity: DiscordActivity = {
    type: activityTypeCode(config.activityType),
    status_display_type: statusDisplayCode(config.statusDisplayType),
    ...(details ? { details } : {}),
    ...(state ? { state } : {}),
    timestamps: {
      start: input.sessionStartedAtMs,
      ...(end !== undefined ? { end } : {}),
    },
    ...(assets ? { assets } : {}),
    ...(party ? { party } : {}),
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
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(
    ([left], [right]) => left.localeCompare(right),
  );
  return `{${entries
    .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`)
    .join(",")}}`;
}
