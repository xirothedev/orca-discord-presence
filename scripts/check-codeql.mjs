import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export function highFindings(sarif) {
  assert.ok(Array.isArray(sarif.runs), "Invalid SARIF output");
  assert.ok(sarif.runs.length > 0, "CodeQL returned no analysis runs");
  return sarif.runs.flatMap((run) => {
    const rules = new Map(
      (run.tool?.driver?.rules || []).map((rule, index) => [
        rule.id || `index:${index}`,
        rule,
      ]),
    );
    return (run.results || []).filter((result) => {
      const rule =
        rules.get(result.ruleId) || rules.get(`index:${result.ruleIndex}`);
      const severity = Number(rule?.properties?.["security-severity"]);
      if (result.ruleId?.startsWith("js/diagnostics/")) {
        const problem = result.properties?.["github/alertNumber"];
        assert.ok(
          !problem,
          "CodeQL extraction diagnostics must not be ignored",
        );
        return false;
      }
      if (!rule)
        throw new Error(
          `CodeQL result has no known security rule: ${result.ruleId || result.ruleIndex}`,
        );
      assert.ok(
        Number.isFinite(severity),
        `CodeQL security result lacks severity: ${result.ruleId}`,
      );
      return severity >= 7;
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
