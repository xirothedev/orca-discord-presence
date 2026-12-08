# CI and Orca delivery

The pipeline validates changes, prepares reviewed releases, and publishes this plugin to the Orca community catalog. The design was agreed on November 30, 2026.

## Compatibility and checks

The worker supports Orca `>=1.4.260`, plugin API major 1. Orca runs it in Node, not Bun. Runtime tests use Orca's checksum-pinned TypeScript loader and `orca/testing` assets from the minimum supported release and a pinned current release. The manifest's minimum version must match the minimum pin in `ci/toolchain.json`.

Required platform lanes cover Linux x64, Windows x64, and macOS ARM64. Linux also exercises the minimum supported Orca version. These lanes test local Unix sockets or Windows named pipes, configuration, reconnect behavior, worker activation, and cleanup without a running Discord desktop client. They do not certify every supported CPU or older OS release.

Formatting, linting, type checking, the existing Bun tests, release/workflow guards, dependency auditing, and offline Orca validation run centrally. CodeQL retains its SARIF output for diagnosis and fails on high or critical security findings, extraction errors, or unknown security results. CodeQL scans on pull requests, main, and a weekly schedule. Required checks block merging; dependency updates remain reviewed pull requests.

Bun is pinned by `package.json#packageManager`, with its executable revision checked before project scripts run. The published canary is installed through npm because the declared stable Bun version did not exist and the inspected setup-bun resolver could not install this immutable npm canary. This is a narrow exception to the team's setup-bun example, not permission to use a moving canary. Node 24 runs plugin tests; Node 26 runs semantic-release.

## Preparing a release

Only a maintainer starts release preparation, from trusted `main`. Use the **Prepare release** workflow. The first release is `0.0.1`, with a curated initial changelog entry.

After the first release, semantic-release analyzes Conventional Commit squash titles and generates the candidate version and notes. `fix:` and `perf:` produce a patch, `feat:` produces a minor, and a breaking change produces a major, including during `0.x`. Changes containing only ordinary documentation, tests, or chores do not produce a release.

Preparation updates `package.json`, `orca-plugin.json`, `CHANGELOG.md`, and the release plan together in a pull request. The plan records the analyzed commit, previous release, approved notes, and note date. Review and merge this pull request with a `chore(release): ...` title. If other work reaches main first, prepare the candidate again.

The release workflow never commits directly to protected main. Main requires a pull request and successful CI, including for administrators. A second reviewer is not required. Squash commit subjects use the validated PR title.

GitHub may require a maintainer to approve workflow runs on a release PR created with `GITHUB_TOKEN`. This workflow-run approval is separate from a PR review. No personal access token is required.

## Publishing to Orca

After the release PR merges, start **Publish release** and enter its expected version without a `v` prefix. This input confirms the calculated version; it cannot select a different version.

Publication checks the exact merged commit, successful CI, the previous release, all version values, and the approved changelog before creating `v<version>`. The initial `v0.0.1` is a deliberate bootstrap outside semantic-release because its first calculated release would be `1.0.0`. Later releases use semantic-release with validation hooks that run before tag creation. npm publication is disabled.

The public repository has the `orca-plugin` topic. Orca discovers version tags and validates them automatically, normally within an hour. A pushed tag is a submitted release, not a completed deployment. Catalog verification must match plugin identity, source repository, version, commit, content hash, execution profile, and minimum Orca version. Verification runs through explicit workflows, not through a tag event that `GITHUB_TOKEN` may suppress.

Catalog availability does not mean every desktop has updated. New community releases have a platform-controlled waiting period before automatic updates.

## Failure and recovery

CI or release-plan failures stop publication before tagging. Fix the cause and regenerate the release PR when the analyzed base changes.

If tagging succeeds but catalog verification times out, preserve the tag. Re-run catalog verification for that exact version and commit; inspect the Orca listing for rejection details. Do not re-run publication to force the same version.

If a published version is broken, prepare a corrective or revert PR with a patch-producing Conventional Commit title, pass the same checks, and publish the next calculated version. Never move or delete a published version tag.

Before the first public release and after changes to desktop integration, smoke-test an actual Orca desktop with local Discord: approve the trusted worker, set a valid Discord application ID, change focused workspace and agent status, change settings, then disable/reload the plugin and confirm presence and sockets are cleared. CI does not claim to replace this desktop smoke test.

## Maintenance

Dependabot covers Bun dependencies and GitHub Actions. Action references use full commit SHAs with version comments. Bun, Node, and Orca compatibility pins are explicit and reviewed. `ci/codeql-severities.json` records the security-query severities for the pinned CodeQL bundle because pull-request SARIF can omit its rule table. Regenerate that map from the pinned bundle when updating CodeQL; an unknown security rule fails closed. Update Orca assets and their checked-in hashes together, retain the minimum-version lane, and run all gates after an update.

Use existing GitHub-hosted runners and repository services. The pipeline needs no new paid service or Orca publishing token.
