# Discord Presence

The language for what an Orca working session shows on a local Discord profile.

## Language

**Presence**:
What Discord shows about the current Orca session, including both lines of the activity card.
_Avoid_: Status, state, activity, RPC payload

**Session**:
One continuous stretch of presence, with a single start time, until presence is cleared or that start time is reset.
_Avoid_: Connection, process, uptime

**IPC connection**:
The pipe from this plugin to Local Discord.
_Avoid_: Session, connection

**Focused workspace**:
The Orca workspace currently in front.
_Avoid_: Project, repo, folder

**Worktree**:
A git worktree Orca opened as a workspace.
_Avoid_: Branch, checkout

**Folder workspace**:
A workspace that is not a worktree.
_Avoid_: Directory, project

**Agent**:
A coding agent Orca is running in a workspace terminal.
_Avoid_: Bot, model, assistant, terminal

**Primary agent**:
The highest-ranked agent in the focused workspace. Its status is the agent status. The default card does not show its name.
_Avoid_: Main agent, viewed harness

**Viewed harness**:
The coding agent in the terminal the person is looking at.
_Avoid_: Primary agent, folder

**Token total**:
The combined token count across providers for all time.
_Avoid_: Token, secret, cost

**Secret**:
A credential, session id, prompt, message text, or path. Never part of Presence.
_Avoid_: Token total

**Agent status**:
The label for the primary agent: Running, Thinking, Waiting, or Idle.
_Avoid_: State, presence

**Running**:
The primary agent is doing work.
_Avoid_: Working, active

**Thinking**:
The primary agent is reasoning and not yet acting.
_Avoid_: Working, streaming

**Waiting**:
The primary agent needs a person.
_Avoid_: Blocked, permission

**Idle**:
The agent status when the primary agent is not Running, Thinking, or Waiting.
_Avoid_: Done, inactive

**Idle presence**:
Presence after the idle timeout, and only while agent status is Idle.
_Avoid_: AFK, away, quiet

**Suppressed workspace**:
A workspace that matches an ignore pattern, so it has no presence.
_Avoid_: Hidden project, private repo

**Repository link**:
The optional presence button that opens the workspace's git remote.
_Avoid_: Git URL, remote

**Visibility**:
Whether that remote is public, private, or unknown.
_Avoid_: Secret, confidential

**Allowlist**:
Remotes that may still show a repository link when visibility is not public.
_Avoid_: Whitelist

**Presence template**:
A presence string whose variables are filled from the session.
_Avoid_: Format string, message

**Presence variable**:
A named placeholder in a presence template.
_Avoid_: Token, placeholder

**Discord application**:
The Discord app that owns this presence. Its ID is the only identifier presence uses.
_Avoid_: Bot, webhook, token, client secret

**Local Discord**:
The Discord desktop client on this machine.
_Avoid_: Discord web, Orca
