import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const severityCache = new Map();

export async function ruleSeverity(ruleId) {
  if (severityCache.has(ruleId)) return severityCache.get(ruleId);
  assert.ok(
    /^[a-z0-9][a-z0-9/-]*$/.test(ruleId),
    "Invalid CodeQL security rule ID",
  );
  const [language, ...parts] = ruleId.split("/");
  assert.ok(
    language && parts.length > 0 && !ruleId.includes(".."),
    "Invalid CodeQL rule ID",
  );
  const languageName = language === "js" ? "javascript" : language;
  const query = ruleId.replace("/", "-");
  const response = await fetch(
    `https://codeql.github.com/codeql-query-help/${languageName}/${query}/`,
    { signal: AbortSignal.timeout(30_000) },
  );
  assert.ok(
    response.ok,
    `Cannot verify CodeQL rule severity: ${ruleId} (HTTP ${response.status} at ${response.url})`,
  );
  const html = await response.text();
  const match = /Security severity:\s*([0-9]+(?:\.[0-9]+)?)/i.exec(html);
  assert.ok(match, `CodeQL rule has no severity: ${ruleId}`);
  const severity = Number(match[1]);
  severityCache.set(ruleId, severity);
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
