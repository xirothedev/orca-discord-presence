const HARNESS_NAMES: Record<string, string> = {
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

function harnessName(agent: string): string {
  const key = agent.trim().toLowerCase();
  if (HARNESS_NAMES[key]) return HARNESS_NAMES[key];
  return key
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export interface HarnessPane {
  id: string;
  agent?: string | null;
  title?: string | null;
  imageKey?: string | null;
}

const ASSET_KEY = /^[a-zA-Z0-9_-]{1,64}$/;

/**
 * The harness in the focused terminal. A title is not a harness, and a URL
 * is not an uploaded asset key.
 */
export function viewedHarness(input: {
  focusedId?: string | null;
  panes: readonly HarnessPane[];
}): { name: string; agentId: string; imageKey: string } {
  const focusedId = input.focusedId?.trim() ?? "";
  if (!focusedId) return { name: "", agentId: "", imageKey: "" };
  const pane = input.panes.find((item) => item.id === focusedId);
  const agent = pane?.agent?.trim() ?? "";
  if (!agent) return { name: "", agentId: "", imageKey: "" };
  const imageKey = pane?.imageKey?.trim() ?? "";
  return {
    name: harnessName(agent),
    agentId: agent,
    imageKey: ASSET_KEY.test(imageKey) ? imageKey : "",
  };
}
