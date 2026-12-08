const SCALES = [
  { div: 1_000n, suffix: "k" },
  { div: 1_000_000n, suffix: "m" },
  { div: 1_000_000_000n, suffix: "b" },
  { div: 1_000_000_000_000n, suffix: "t" },
] as const;

/** The token total written for a glance. Empty when the raw count is missing. */
export function shortTokenTotal(raw: string | undefined): string {
  const trimmed = raw?.trim() ?? "";
  if (!/^\d+$/.test(trimmed)) return "";
  const value = BigInt(trimmed);
  if (value < 1_000n) return value.toString();
  let tier = 0;
  while (tier < SCALES.length - 1 && value >= scaleAt(tier + 1).div) {
    tier += 1;
  }
  return formatTier(value, tier);
}

function scaleAt(tier: number): (typeof SCALES)[number] {
  const scale = SCALES[tier];
  if (!scale) return SCALES[0];
  return scale;
}

function formatTier(value: bigint, tier: number): string {
  const { div, suffix } = scaleAt(tier);
  const tenths = value * 10n;
  const whole = tenths / div;
  const remainder = tenths % div;
  const rounded = remainder * 2n >= div ? whole + 1n : whole;
  if (rounded >= 10_000n && tier < SCALES.length - 1) {
    return formatTier(value, tier + 1);
  }
  if (rounded >= 1_000n) return `${rounded / 10n}${suffix}`;
  return `${rounded / 10n}.${rounded % 10n}${suffix}`;
}
