# Discord Presence

The language for what an Orca working session shows on a local Discord profile.

## Language

**Presence**:
The Rich Presence card Discord shows for this session: activity type, details, state, images, and buttons.
_Avoid_: Status, activity, RPC payload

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

**Agent count**:
The number of agents in the focused workspace, including agents that are done.
_Avoid_: Working count, dashboard count, token total

**Token total**:
The combined token count across providers for all time. Empty until Orca sends it.
_Avoid_: Token, secret, cost, agent count, short token total

**Short token total**:
The token total written for a person to read at a glance. Empty when the token total is empty.
_Avoid_: Token total, cost

**Status display type**:
Which of the application name, State, or Details Discord shows after the activity type verb in the member list.
_Avoid_: Presence, activity type, agent status

**Secret**:
A credential, session id, prompt, message text, or path. Never part of Presence.
_Avoid_: Token total

**Details**:
The first line of a Presence. What the person is currently doing.
_Avoid_: Big text, title, description

**State**:
The second line of a Presence.
_Avoid_: Agent status, party, subtitle

**Large image**:
The main picture on a Presence.
_Avoid_: Big image, cover, avatar

**Large text**:
The hover text on the large image.
_Avoid_: Big text, tooltip, details

**Small image**:
The badge on the large image. The viewed harness asset when the user has set one, otherwise the static asset they set. Empty only when neither is set.
_Avoid_: Logo, downloaded icon, primary agent

**Small text**:
The hover text on the small image.
_Avoid_: Caption, state

**Button**:
A link on a Presence. A Presence has at most two: the repository link, when it is allowed, and one custom button.
_Avoid_: Third button, profile link

**Activity type**:
The verb Discord shows before the application name: Playing, Listening to, Watching, or Competing in.
_Avoid_: Status, presence, streaming

**User text**:
A word the user typed. Not a fact from Orca, and not a template.
_Avoid_: Secret, token, presence variable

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

**Active presence**:
Presence while idle presence is not showing.
_Avoid_: Working, Running

**Idle presence**:
Presence after the idle timeout, and only while agent status is Idle. It replaces Details and State. It replaces the large image only when an idle image is set.
_Avoid_: AFK, away, quiet, active presence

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
