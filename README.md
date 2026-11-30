# Orca Discord RPC

Stream the focused Orca workspace, git worktree, and coding agent to a local Discord desktop client.

Plugin id: `xirothedev.discord-rpc`. Author: Xiro The Dev. License: MIT.

Words in this README follow [GLOSSARY.md](./GLOSSARY.md). Decisions that are easy to "fix" by accident are in [docs/adr](./docs/adr).

## Presence variables

Use these in details, state, image text, and the custom button. `{empty}` is a blank Discord will keep; a normal space is trimmed away.

| Variable                       | Meaning                                                           |
| ------------------------------ | ----------------------------------------------------------------- |
| `{app_name}`                   | Name shown for this plugin. Default `Orca`.                       |
| `{agent_name}`                 | Viewed harness in the focused terminal. Empty until Orca says which terminal is in front. |
| `{agent_status}`               | `Running`, `Thinking`, `Waiting`, or `Idle`.                      |
| `{workspace}`                  | Focused workspace name. `No workspace` or `unknown` when missing. |
| `{worktree}`                   | Worktree name, or the folder name for a folder workspace.         |
| `{git_branch}`                 | Branch. `unknown` when missing.                                   |
| `{git_repo}`                   | Repository name.                                                  |
| `{git_owner}`                  | Owner from the remote. Empty when missing.                        |
| `{git_url}`                    | HTTPS form of the remote. Empty when missing.                     |
| `{file_name}`                  | Open file name. Empty until Orca exposes the focused file.        |
| `{file_extension}`             | Extension of that file. Empty today.                              |
| `{lang}` / `{Lang}` / `{LANG}` | Language of that file, in three casings. Empty today.             |
| `{empty}`                      | Blank that still counts as text.                                  |
| `{working_count}`              | Yellow Working count from the Agent Dashboard. Empty until Orca exposes it. |
| `{dashboard_count}`            | Working plus Done. Empty until Orca exposes it.                   |
| `{token_total}`                | Combined all-time token total, raw digits. Empty until Orca exposes it. |
| `{token_total_short}`          | That same count as `12.4k`, `220m`, `1.3b`, or `35.1b`. Empty when the total is empty. |
| `{agent_count}`                | Agents in the focused workspace, including done. |
| `{text_1}` `{text_2}` `{text_3}` | Words you type. Not expanded. |

Turning off **Show workspace name**, **Show git branch**, or **Show agent status** renders those variables as `Hidden`.

## Discord application

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and create an application.
2. Copy the Application ID. That is the Discord Client ID setting. The default `123456789012345678` is a placeholder and will not connect.
3. If you use asset keys rather than image URLs, upload those images on the application's Rich Presence art assets. Keys are names like `orca`. The large image may be an HTTP or HTTPS URL. The small image must be an uploaded asset key. A URL there is dropped.
4. Discord desktop must be running on this machine. The browser app has no IPC socket. Flatpak (`app/com.discordapp.Discord`) and Snap (`snap.discord`) sockets are scanned, as are `discord-ipc-0` through `discord-ipc-9`.

Presence updates at most once every 15 seconds, and only when the text actually changed.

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
