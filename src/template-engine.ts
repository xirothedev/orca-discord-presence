/**
 * VSCord-style `{variable}` interpolation.
 * `{empty}` is a Discord-safe blank: two zero-width spaces. Discord trims
 * normal whitespace and rejects empty details/state, but still accepts this.
 */

import { shortTokenTotal } from "./short-token-total.js";

export const DISCORD_EMPTY = "\u200b\u200b";

export type TemplateContext = Record<string, string | undefined>;

const TOKEN = /\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g;

/** Credentials never render. Session ids and paths are opt-in template data. */
const BLOCKED =
  /^(secret|password|credential|credentials|api_key|api_token|access_token|auth_token|private_key)$/i;

function isBlockedVariable(key: string): boolean {
  return BLOCKED.test(key);
}

export function renderTemplate(
  template: string,
  context: TemplateContext = {},
): string {
  return template.replace(TOKEN, (_match, rawKey: string) => {
    if (rawKey === "empty") return DISCORD_EMPTY;
    if (rawKey === "token_total_short") {
      return shortTokenTotal(context.token_total);
    }
    if (rawKey === "recent_session_tokens_short") {
      return shortTokenTotal(context.recent_session_tokens);
    }
    if (isBlockedVariable(rawKey)) return "";
    const value = context[rawKey as keyof TemplateContext];
    return value ?? "";
  });
}

export function templateUses(template: string, key: string): boolean {
  return new RegExp(`\\{${key}\\}`).test(template);
}
