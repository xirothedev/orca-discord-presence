// Panel ↔ worker contract. Both sides read this file for types.
export {};

export interface PresencePreviewPayload {
  enabled: boolean;
  configured: boolean;
  connection: "disconnected" | "connecting" | "connected";
  coverage: string;
  coverageNotes: readonly string[];
  period: string;
  variables: Record<string, string>;
  activity: {
    type?: number;
    status_display_type?: number;
    details?: string;
    state?: string;
    timestamps?: { start?: number; end?: number };
    assets?: Record<string, string>;
    party?: { id?: string; size?: [number, number] };
    buttons?: { label: string; url: string }[];
    instance: boolean;
  } | null;
  suppressed: boolean;
  reason?: string;
}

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
