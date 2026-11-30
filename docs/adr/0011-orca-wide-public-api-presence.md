# Presence aggregates public Orca app data

The default card details in this decision are extended by ADR-0014.

## Context

The previous default card represented one focused workspace. Orca developers can run Agents across workspaces and hosts, so that card did not represent the app's current activity. Orca's renderer has richer dashboard and focus state, but the plugin Host API does not expose all of it.

## Decision

Build one Presence from workspaces and Agents returned by the documented public plugin Host API. Reconcile on workspace and Agent events and periodically. Treat the Lead agent as a representative, not as the focused Agent. Report partial or unknown Data coverage instead of presenting an incomplete snapshot as an exact total.

Do not call Orca renderer bridges, inspect usage files, parse terminal output, or query GitHub to fill API gaps. Track global focus, authoritative usage, line-change, and pull-request data as Wayfinder work for the API owner.

## Consequences

The shipped card leads with the current Working agent count and Lead agent. Historical metrics use an explicit Reporting period; live status remains a snapshot. Agent lists and workspaces can be capped or stale, so some totals remain approximate until Orca provides host-qualified identities and coverage.

This decision supersedes ADR-0008's focused-workspace/dashboard-count default. ADR-0003's public-API-only data boundary remains in force.
