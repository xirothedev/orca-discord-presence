export const ACTIVITY_TYPES = [
  "playing",
  "listening",
  "watching",
  "competing",
] as const;

export const STATUS_DISPLAYS = ["name", "state", "details"] as const;

export type ActivityTypeName = (typeof ACTIVITY_TYPES)[number];
export type StatusDisplayName = (typeof STATUS_DISPLAYS)[number];

const ACTIVITY_CODE = {
  playing: 0,
  listening: 2,
  watching: 3,
  competing: 5,
} as const;

const DISPLAY_CODE = {
  name: 0,
  state: 1,
  details: 2,
} as const;

export function activityTypeCode(name: ActivityTypeName): number {
  return ACTIVITY_CODE[name];
}

export function statusDisplayCode(name: StatusDisplayName): number {
  return DISPLAY_CODE[name];
}

export function parseActivityType(value: unknown): ActivityTypeName {
  return ACTIVITY_TYPES.includes(value as ActivityTypeName)
    ? (value as ActivityTypeName)
    : "playing";
}

export function parseStatusDisplay(value: unknown): StatusDisplayName {
  return STATUS_DISPLAYS.includes(value as StatusDisplayName)
    ? (value as StatusDisplayName)
    : "name";
}
