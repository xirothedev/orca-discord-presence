import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export function highFindings(sarif) {
  assert.ok(Array.isArray(sarif.runs), "Invalid SARIF output");
  assert.ok(sarif.runs.length > 0, "CodeQL returned no analysis runs");
  return sarif.runs.flatMap((run) => {
    const rules = run.tool?.driver?.rules || [];
    return (run.results || []).filter((result) => {
      const rule =
        rules.find((item) => item.id === result.ruleId) ||
        rules[result.ruleIndex];
      assert.ok(rule, "CodeQL result references an unknown rule");
      return Number(rule?.properties?.["security-severity"] || 0) >= 7;
    });
  });
}

if (process.argv[1]?.endsWith("/check-codeql.mjs")) {
  const folder = process.argv[2];
  const files = (await readdir(folder)).filter((name) =>
    name.endsWith(".sarif"),
  );
  assert.ok(files.length > 0, "CodeQL SARIF output is missing");
  for (const file of files) {
    const findings = highFindings(
      JSON.parse(await readFile(join(folder, file), "utf8")),
    );
    assert.equal(
      findings.length,
      0,
      `High/critical CodeQL findings: ${findings.map((item) => item.ruleId).join(", ")}`,
    );
  }
}
