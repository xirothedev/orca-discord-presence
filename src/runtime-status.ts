import type { IpcConnectionState } from "./presence-types.js";

export interface StatusStateInput {
  mode: "on" | "off" | "idle";
  connection: IpcConnectionState;
  coverage: string;
  notes: string;
  period: string;
}

export interface StatusBarState {
  text: string;
  icon: "activity" | "warning";
  tone: "neutral" | "success" | "warning";
  tooltip: string;
}

export function buildStatusBarState(input: StatusStateInput): StatusBarState {
  const text =
    input.mode === "off"
      ? "RPC off"
      : input.connection === "connected"
        ? input.mode === "idle"
          ? "RPC idle"
          : "RPC on"
        : input.connection === "connecting"
          ? "RPC connecting"
          : "RPC offline";
  const tooltip = [
    "Orca Discord RPC",
    "Discord " + input.connection,
    input.coverage + " data coverage",
    input.notes,
    "Period: " + input.period,
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    text,
    icon: input.connection === "connected" ? "activity" : "warning",
    tone:
      input.mode === "off"
        ? "neutral"
        : input.connection === "connected"
          ? "success"
          : "warning",
    tooltip,
  };
}
