import type { GlobalPresenceSnapshot } from "./global-adapter.js";
import type { PluginConfig } from "./config.js";
import type { PresencePreviewPayload } from "./presence-preview.js";
import type { DiscordActivity, IpcConnectionState } from "./presence-types.js";
import type { WorkspaceSnapshot } from "./presence-types.js";
import { isPlaceholderClientId } from "./config.js";
import { buildTemplateContext } from "./template-context.js";

export function variableValues(
  config: PluginConfig,
  snapshot: WorkspaceSnapshot,
): Record<string, string> {
  const context = buildTemplateContext(config, snapshot);
  return Object.fromEntries(
    Object.entries(context)
      .filter(([, value]) => typeof value === "string")
      .map(([key, value]) => [key, value ?? ""]),
  );
}

export function buildPreview(input: {
  config: PluginConfig;
  global: GlobalPresenceSnapshot;
  snapshot: WorkspaceSnapshot;
  connection: IpcConnectionState;
  activity: DiscordActivity | null;
  suppressed: boolean;
  reason?: string | undefined;
}): PresencePreviewPayload {
  return {
    enabled: input.config.enabled,
    configured: !isPlaceholderClientId(input.config.clientId),
    connection: input.connection,
    coverage: input.global.presence.coverage,
    coverageNotes: input.global.presence.coverageNotes,
    period: input.config.reportingPeriod,
    variables: variableValues(input.config, input.snapshot),
    activity: input.activity,
    suppressed: input.suppressed,
    ...(input.reason ? { reason: input.reason } : {}),
  };
}

export function emptyPreview(
  config: PluginConfig,
  connection: IpcConnectionState,
): PresencePreviewPayload {
  return {
    enabled: config.enabled,
    configured: !isPlaceholderClientId(config.clientId),
    connection,
    coverage: "unknown",
    coverageNotes: [],
    period: config.reportingPeriod,
    variables: {},
    activity: null,
    suppressed: true,
    reason: "disabled",
  };
}
