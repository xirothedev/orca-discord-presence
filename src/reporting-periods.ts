export const REPORTING_PERIODS = [
  "session",
  "today",
  "week",
  "month",
  "all",
  "custom",
] as const;

export type ReportingPeriod = (typeof REPORTING_PERIODS)[number];

export const REPORTING_PERIOD_OPTIONS: readonly {
  value: ReportingPeriod;
  label: string;
}[] = [
  { value: "session", label: "Session" },
  { value: "today", label: "Today" },
  { value: "week", label: "Last 7 days" },
  { value: "month", label: "Last 30 days" },
  { value: "all", label: "All available" },
  { value: "custom", label: "Custom days" },
];

export const REPORTING_PERIOD_LABELS: Record<ReportingPeriod, string> =
  Object.fromEntries(
    REPORTING_PERIOD_OPTIONS.map(({ value, label }) => [value, label]),
  ) as Record<ReportingPeriod, string>;

export function customPeriodLabel(days: number): string {
  return "Last " + days + " days";
}
