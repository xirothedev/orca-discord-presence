import type { DiscordActivity, IpcConnectionState } from "./presence-types.js";

/** One shared shape for worker posts, panel requests, and the preview UI. */
export interface PresencePreviewPayload {
  enabled: boolean;
  configured: boolean;
  connection: IpcConnectionState;
  coverage: string;
  coverageNotes: readonly string[];
  period: string;
  variables: Record<string, string>;
  activity: DiscordActivity | null;
  suppressed: boolean;
  reason?: string | undefined;
}
