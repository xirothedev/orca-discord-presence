// Orca's committed PNG assets, pinned so an upstream change cannot break a release.
const ORCA_ASSETS =
  "https://raw.githubusercontent.com/stablyai/orca/515992d9fbca47853add55d5ab2b44f065eb2ac6/";

export const ORCA_IMAGE = `${ORCA_ASSETS}resources/build/icon.png`;

const BUNDLED_IDS = new Set([
  "amp",
  "ante",
  "antigravity",
  "aug",
  "autohand",
  "cline",
  "codebuddy",
  "codebuff",
  "command-code",
  "continue",
  "copilot",
  "crush",
  "cursor",
  "devin",
  "droid",
  "dsh",
  "freebuff",
  "gemini",
  "goose",
  "grok",
  "hermes",
  "jcode",
  "kilo",
  "kimi",
  "kiro",
  "mimo-code",
  "mistral-vibe",
  "muse",
  "openclaude",
  "openclaw",
  "opencode",
  "prime-agent",
  "qoder",
  "qwen-code",
  "rovo",
  "trae",
  "zcode",
]);

// Orca draws these as inline SVGs rather than supplying standalone PNGs.
const EXTERNAL: Record<string, string> = {
  claude: "https://www.google.com/s2/favicons?domain=claude.ai&sz=64",
  codex: "https://www.google.com/s2/favicons?domain=chatgpt.com&sz=64",
  pi: "https://www.google.com/s2/favicons?domain=pi.dev&sz=64",
  omp: "https://www.google.com/s2/favicons?domain=omp.sh&sz=64",
  aider: "https://aider.chat/assets/icons/favicon-32x32.png",
};

const ALIASES: Record<string, string> = {
  "claude-agent-teams": "claude",
  opencode2: "opencode",
  "qoder-cn": "qoder",
};

export function agentImage(agent: string): string | undefined {
  const id = agent.trim().toLowerCase();
  const key = Object.hasOwn(ALIASES, id) ? ALIASES[id] : id;
  if (!key) return undefined;
  if (BUNDLED_IDS.has(key))
    return `${ORCA_ASSETS}src/shared/agent-icons/${key}.png`;
  return Object.hasOwn(EXTERNAL, key) ? EXTERNAL[key] : undefined;
}
