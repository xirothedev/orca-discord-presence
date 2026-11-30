import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const severities = JSON.parse(
  await readFile(
    new URL("../ci/codeql-severities.json", import.meta.url),
    "utf8",
  ),
);

export function ruleSeverity(ruleId) {
  const severity = severities[ruleId];
  assert.ok(
    Number.isFinite(severity),
    `CodeQL rule is absent from the pinned severity map: ${ruleId}`,
  );
  return severity;
}

export async function highFindings(sarif) {
  assert.ok(Array.isArray(sarif.runs), "Invalid SARIF output");
  assert.ok(sarif.runs.length > 0, "CodeQL returned no analysis runs");
  const findings = await Promise.all(
    sarif.runs.map(async (run) => {
      const rules = new Map(
        (run.tool?.driver?.rules || []).map((rule, index) => [
          rule.id || `index:${index}`,
          rule,
        ]),
      );
      const evaluated = await Promise.all(
        (run.results || []).map(async (result) => {
          if (result.ruleId?.startsWith("js/diagnostics/")) {
            const problem = result.properties?.["github/alertNumber"];
            assert.ok(
              !problem,
              "CodeQL extraction diagnostics must not be ignored",
            );
            return null;
          }
          const rule =
            rules.get(result.ruleId) || rules.get(`index:${result.ruleIndex}`);
          const metadata = rule?.properties?.["security-severity"];
          const severity = metadata
            ? Number(metadata)
            : await ruleSeverity(result.ruleId);
          assert.ok(
            Number.isFinite(severity),
            `CodeQL security result lacks severity: ${result.ruleId}`,
          );
          return severity >= 7 ? result : null;
        }),
      );
      return evaluated.filter(Boolean);
    }),
  );
  return findings.flat();
}

if (process.argv[1]?.endsWith("/check-codeql.mjs")) {
  const folder = process.argv[2];
  const files = (await readdir(folder)).filter((name) =>
    name.endsWith(".sarif"),
  );
  assert.ok(files.length > 0, "CodeQL SARIF output is missing");
  for (const file of files) {
    const findings = await highFindings(
      JSON.parse(await readFile(join(folder, file), "utf8")),
    );
    assert.equal(
      findings.length,
      0,
      `High/critical CodeQL findings: ${findings.map((item) => item.ruleId).join(", ")}`,
    );
  }
}
