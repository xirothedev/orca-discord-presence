import { expect, test } from "bun:test";

import { defaultConfig, parseConfig } from "../src/config.js";

test("defaults to Session and clamps custom reporting days", () => {
  expect(defaultConfig.reportingPeriod).toBe("session");
  expect(defaultConfig.customDays).toBe(7);
  const config = parseConfig({ reportingPeriod: "custom", customDays: 9000 });
  expect(config.reportingPeriod).toBe("custom");
  expect(config.customDays).toBe(365);
});

test("unknown reporting periods fall back to Session", () => {
  expect(parseConfig({ reportingPeriod: "last-forever" }).reportingPeriod).toBe(
    "session",
  );
});
