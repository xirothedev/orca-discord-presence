/**
 * VSCord-style `{variable}` interpolation.
 * `{empty}` is a Discord-safe blank: two zero-width spaces. Discord trims
 * normal whitespace and rejects empty details/state, but still accepts this.
 */

export const DISCORD_EMPTY = "\u200b\u200b";

export interface TemplateContext {
  app_name?: string;
  agent_name?: string;
  agent_status?: string;
  worktree?: string;
  workspace?: string;
  git_branch?: string;
  git_repo?: string;
  git_owner?: string;
  git_url?: string;
  file_name?: string;
  file_extension?: string;
  lang?: string;
  Lang?: string;
  LANG?: string;
  empty?: string;
}

const TOKEN = /\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g;

export function renderTemplate(
  template: string,
  context: TemplateContext = {},
): string {
  return template.replace(TOKEN, (_match, rawKey: string) => {
    if (rawKey === "empty") return DISCORD_EMPTY;
    const value = context[rawKey as keyof TemplateContext];
    return value ?? "";
  });
}

export function templateUses(
  template: string,
  key: keyof TemplateContext,
): boolean {
  return new RegExp(`\\{${key}\\}`).test(template);
}
