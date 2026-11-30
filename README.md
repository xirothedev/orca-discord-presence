# Orca Discord RPC

Stream app-wide Orca activity, work time, and coding-agent status to a local Discord desktop client.

Plugin id: `xirothedev.discord-rpc`. Author: Xiro The Dev. License: MIT.

Words in this README follow [GLOSSARY.md](./GLOSSARY.md). Decisions that are easy to "fix" by accident are in [docs/adr](./docs/adr).

## Presence variables

Use these in details, state, image text, and buttons. `{empty}` is a blank Discord will keep; a normal space is trimmed away. Every value is opt-in: the template decides what reaches Discord. The panel lists each variable with its source and availability.

| Variable | Meaning |
| --- | --- |
| `{agent_summary}` | Working, waiting and blocked counts; partial counts use `~`. Shows an unavailable message if counts are unknown. |
| `{working_count}` | Working agents across every workspace the public API lists. A snapshot, shown with `~` when coverage is partial. |
| `{agent_count}`, `{waiting_count}`, `{blocked_count}`, `{done_count}`, `{engaged_count}` | Agent counts from the same snapshot. |
| `{workspace_count}`, `{host_count}` | Workspaces and hosts Orca can list. |
| `{coverage}`, `{coverage_note}` | `complete`, `partial`, or `unknown`, plus the gaps the host API reported. Exact counts use no prefix; partial counts use `~`; unknown counts are blank instead of zero. |
| `{lead_agent}`, `{lead_agent_status}` | Lead agent: a representative chosen by status and recency. It is not the focused Agent. |
| `{lead_agent_task}`, `{lead_agent_title}`, `{lead_agent_terminal}`, `{lead_agent_session_id}`, `{lead_agent_started_at}` | Other public fields of the Lead agent. Empty when Orca omits them. |
| `{lead_workspace}`, `{lead_workspace_id}`, `{lead_workspace_path}`, `{lead_workspace_branch}`, `{lead_workspace_host}`, `{lead_workspace_kind}`, `{lead_workspace_project}`, `{lead_workspace_project_id}`, `{lead_workspace_status}`, `{lead_workspace_unread}`, `{lead_workspace_terminals}`, `{lead_workspace_last_activity}` | Public workspace fields of the Lead agent, including its reported status. Paths and ids are opt-in. |
| `{period}`, `{period_label}` | Selected reporting period and its label. |
| `{work_time}`, `{work_time_hours}` | Summed working-agent time (agent-hours) inside the period. Overlapping agents each count. |
| `{sessions_completed}`, `{agents_used}`, `{workspaces_used}` | Counts inside the period, from local history and observed intervals. |
| `{history_coverage}`, `{history_note}` | `local`, `partial`, or `unavailable`, with the local-only caveat. |
| `{recent_session_title}`, `{recent_session_agent}`, `{recent_session_workspace}`, `{recent_session_branch}`, `{recent_session_id}`, `{recent_session_updated_at}`, `{recent_session_message_count}` | Most recent local session inside the period. Capped at 200 sessions; its title can be the start of its first message. |
| `{recent_session_host}`, `{recent_session_created_at}`, `{recent_session_running}` | Host, creation time, and running flag of that local session. |
| `{recent_session_tokens}`, `{recent_session_tokens_short}` | Token count of that one local session, raw or shortened. Never a global token total. |
| `{app_name}`, `{text_1}`, `{text_2}`, `{text_3}`, `{empty}` | Plugin name, your own text, and the Discord-safe blank. |
| `{workspace}`, `{worktree}`, `{git_branch}`, `{git_repo}`, `{git_owner}`, `{git_url}` | Focused workspace and local git fields. `unknown` when missing. |
| `{agent_name}`, `{agent_status}` | Viewed harness and focused Agent status. Empty until Orca identifies the pane. |
| `{file_name}`, `{file_extension}`, `{lang}`, `{Lang}`, `{LANG}` | Open file fields. Empty until Orca exposes focus. |
| `{dashboard_count}`, `{token_total}`, `{token_total_short}` | Legacy gaps. Always empty; use the app-wide and recent-session variables. |

Credentials are still blocked even if a template names them. Session ids and paths are allowed because the person choosing the template owns publication.

The shipped templates are `{agent_summary}` and `{lead_agent} · {lead_agent_status}`. They do not include repository or workspace identifiers. The default buttons link to Orca and this plugin. An allowed repository button takes the first slot, ahead of the custom buttons.

The default party size shows Working / total observed Agents when coverage is complete and at least one Agent is present. It is a status ratio, not a capacity or an invitation. Turn it off with **Show working / total agents**, or set a manual party maximum to override it. No countdown is enabled by default.

## Reporting period and coverage

Choose Session (default), Today, Last 7 days, Last 30 days, All available, or Custom days (1–365) in Settings or the panel. Live agent status stays a snapshot; only historical values honor the period. Work time is summed agent-hours from observed working intervals, so two working Agents for one hour count as two hours.

`All available` covers only data this plugin actually has: the current Orca session, observed intervals, and the local Agent Session History slice. The `history:read` capability is used only for the documented `agent.listSessions` host call; the plugin never reads provider files or usage files directly. Orca does not yet expose global usage, exact focus, line changes, or pull requests through the public API. Those gaps are tracked in the [Wayfinder map](https://github.com/xirothedev/orca-discord-presence/issues/3) and its child issues.

## Discord application

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and create an application.
2. Copy the Application ID. That is the Discord Client ID setting. The default `123456789012345678` is a placeholder and will not connect.
3. The default large image and most Lead agent images link to public PNGs in Orca's source at a pinned revision. The list covers the 45 Agent launchers at that revision, including aliases. For Claude, Codex, Pi and OMP the default uses Google's favicon service; Aider uses its own site's icon. Discord fetches these URLs, so image availability depends on those services and the request reveals which image was requested. You can turn off default Lead agent images, choose an HTTP(S) URL, or map an agent id to an asset key uploaded to your Discord application. Mapping entries accept only asset keys. Brand rights belong to their owners.
4. Discord desktop must be running on this machine. The browser app has no IPC socket. Flatpak (`app/com.discordapp.Discord`) and Snap (`snap.discord`) sockets are scanned, as are `discord-ipc-0` through `discord-ipc-9`.

Presence updates at most once every 15 seconds, and only when the text actually changed.

## Panel and status bar

The **Discord Presence** panel in the right sidebar has an overview with connection state, data coverage and a live preview; editable Discord fields; statistics with the reporting period; a searchable variable browser; and harness image mappings. It edits the same settings as Settings → Plugins → Orca Discord RPC, and the preview comes from the worker, not a second calculation.

The status bar item reflects the real Discord IPC connection (`RPC on`, `RPC connecting`, `RPC offline`, or `RPC off`) and reports data coverage in its tooltip. It is also the connection shortcut. Presence publishes at most once every 15 seconds and only when the payload changed. Join and spectate secrets are never sent because Orca has no public action for an accepted invite.

## Privacy

Ignored workspaces is one glob per line (Orca settings cannot store a string array). A match on workspace name, worktree, repo, path, or folder name suppresses presence.

The repository link is hidden when the remote is not HTTPS, when visibility is private, or when visibility is unknown, unless the remote matches the allowlist. Orca does not report visibility, so unknown is the normal case: add a glob such as `acme/billing` or turn off **Hide private repository links**.

`Orca Discord RPC: Toggle Workspace Privacy` adds or removes the focused workspace name.

## Run it in Orca

From this directory, with the Orca CLI (not the GNOME screen reader):

```sh
bun install
bun test
bun run build
bun run validate:plugin
```

Bun is the toolchain. Orca still runs the worker in Node and loads `src/index.ts` itself, so nothing is bundled. Do not call `Bun.*` from `src/`.

```sh
bun fmt
bun lint
bun check
```

`bun run build` is those three: format check, lint, then typecheck. `bun check` uses `tsconfig.json` for the worker and `tsconfig.test.json` for tests.

`bun run validate:plugin` runs `orca-ide plugin validate .`. If your shell already has Orca's CLI on `ORCA_CLI_COMMAND`, this is the same check:

```sh
"$ORCA_CLI_COMMAND" plugin validate .
```

Load the folder while you work:

```sh
orca-ide plugin dev watch .
```

Approve the trusted worker when Orca asks. Then set the Discord Client ID under Settings → Plugins → Orca Discord RPC. Commands:

- Orca Discord RPC: Toggle
- Orca Discord RPC: Reconnect
- Orca Discord RPC: Toggle Workspace Privacy

The status bar item stays visible so the worker is not stopped between events.

## Publish checklist

1. Use Conventional Commit PR titles and squash merging. Required CI validates the plugin on Linux, Windows, and macOS.
2. Start **Prepare release** on `main`. Review and merge its version, changelog, and release-plan PR.
3. Start **Publish release** and confirm the expected version. The first release is `0.0.1`; semantic-release calculates subsequent versions.
4. Deployment succeeds only when the exact version, commit, and content hash are verified in Orca's catalog.
5. Keep published tags immutable. Use a new corrective release for recovery.

See [CI and Orca delivery](./docs/ci-cd.md) for toolchain pins, checks, release approvals, desktop smoke tests, and recovery.

`publisher` is set to `xirothedev` so a local folder installs as `xirothedev.discord-rpc`. Catalog installs name the publisher from the GitHub owner. `validate` warns that `publisher` is deprecated; that warning is expected.
