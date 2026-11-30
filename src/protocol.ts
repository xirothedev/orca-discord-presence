// Panel ↔ worker contract. Both sides read this file for types.
import type { PresencePreviewPayload } from "./presence-preview.js";

export type { PresencePreviewPayload } from "./presence-preview.js";

declare module "orca" {
  interface PluginRequests {
    "presence.preview": { input: undefined; output: PresencePreviewPayload };
    "presence.reconnect": { input: undefined; output: string };
    "presence.toggle": { input: undefined; output: string };
  }
  interface PluginPanelEvents {
    "presence.changed": PresencePreviewPayload;
  }
}
