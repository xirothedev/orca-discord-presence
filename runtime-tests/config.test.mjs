import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultConfig,
  isPlaceholderClientId,
  parseConfig,
  parseList,
  serializeList,
} from "../src/config.ts";

test("settings reject wrong types and bound numeric input", () => {
  const config = parseConfig({
    enabled: "false",
    showRepoButton: null,
    idleTimeoutSeconds: "3.9",
    idleAction: "other",
  });
  assert.equal(config.enabled, true);
  assert.equal(config.showRepoButton, true);
  assert.equal(config.idleTimeoutSeconds, 30);
  assert.equal(config.idleAction, "show_idle");
  assert.equal(
    parseConfig({ idleTimeoutSeconds: 1e9 }).idleTimeoutSeconds,
    86400,
  );
  assert.equal(
    parseConfig({ idleTimeoutSeconds: Infinity }).idleTimeoutSeconds,
    defaultConfig.idleTimeoutSeconds,
  );
  assert.deepEqual(parseConfig(null), defaultConfig);
  assert.equal(parseConfig({ activityType: "nope" }).activityType, "playing");
  assert.equal(
    parseConfig({ statusDisplayType: "state" }).statusDisplayType,
    "state",
  );
  assert.deepEqual(
    parseConfig({
      harnessImages:
        "Codex=codex-badge\nnot a line\nclaude=https://cdn.example/logo.png",
    }).harnessImages,
    { codex: "codex-badge" },
  );
});

test("list settings trim, filter and round-trip their manifest representation", () => {
  const values = ["private-*", "acme/secret"];
  assert.deepEqual(parseList(" private-*\r\n,acme/secret, ,"), values);
  assert.deepEqual(
    parseList([false, " private-* ", "", "acme/secret"]),
    values,
  );
  assert.deepEqual(parseList(serializeList(values)), values);
  assert.deepEqual(parseList({}), []);
});

test("settings bound text and preserve safe defaults for a missing application ID", () => {
  const config = parseConfig({
    clientId: "  ",
    appName: "  ",
    detailsTemplate: "x".repeat(500),
    enabled: false,
  });
  assert.equal(isPlaceholderClientId(config.clientId), true);
  assert.equal(config.appName, defaultConfig.appName);
  assert.equal(config.detailsTemplate.length, 256);
  assert.equal(config.enabled, false);
  assert.equal(isPlaceholderClientId("123000000000000001"), false);
});
