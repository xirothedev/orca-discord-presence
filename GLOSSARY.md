# Discord Presence

The language for what one Orca app instance shows on a local Discord profile.

## Language

**Presence**:
The Rich Presence card Discord shows for one Orca app instance: activity type, details, state, images, timestamps, party data, and buttons.
_Avoid_: Status, activity, RPC payload

**Session**:
One continuous stretch of Presence, beginning when it is first published and ending when it is disabled or cleared. A Discord reconnect or Orca restart does not by itself end the Session.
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

**Lead agent**:
The Agent selected to represent current Orca activity when no focused Agent is available. A Lead agent is not necessarily the Agent in the terminal the person is viewing.
_Avoid_: Focused agent, primary agent

**Focused agent**:
The Agent in the terminal pane the person is viewing. Orca's current public plugin API does not identify this Agent.
_Avoid_: Primary agent, lead agent

**Viewed harness**:
The coding agent in the terminal the person is looking at.
_Avoid_: Lead agent, folder

**Agent count**:
The number of Agents in all included workspaces that the Orca public plugin API returns, including Agents that are done.
_Avoid_: Working count, dashboard count, token total

**Working agent count**:
The number of Agents whose current state is working.
_Avoid_: Active count, dashboard count

**Engaged agent count**:
The number of Agents whose current state is working, waiting, or blocked.
_Avoid_: Working agent count, dashboard count

**Data coverage**:
How fully a Presence snapshot represents the workspaces and Agents Orca could expose. Coverage can be partial or unknown when a list is capped, a host cannot be read, or the API omits coverage information.
_Avoid_: Exact total, complete by default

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
A credential or raw conversation content. Public API metadata such as a session id, title, workspace name, or path can be made available as a Presence variable; the user decides whether a template publishes it.
_Avoid_: Token total, session metadata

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
The badge on the large image. It can use a Discord asset key or a public image URL chosen by the user; Orca logos are not downloaded by the plugin.
_Avoid_: Logo, downloaded icon, primary agent

**Small text**:
The hover text on the small image.
_Avoid_: Caption, state

**Button**:
A link on a Presence. A Presence has at most two buttons, configured by the user.
_Avoid_: Third button, profile link

**Activity type**:
The verb Discord shows before the application name: Playing, Listening to, Watching, or Competing in.
_Avoid_: Status, presence, streaming

**User text**:
A word the user typed. Not a fact from Orca, and not a template.
_Avoid_: Secret, token, presence variable

**Agent status**:
The label for the Lead agent: Running, Thinking, Waiting, Blocked, or Idle.
_Avoid_: State, presence

**Running**:
The Lead agent is doing work.
_Avoid_: Working, active

**Thinking**:
The Lead agent is reasoning and not yet acting.
_Avoid_: Working, streaming

**Waiting**:
The Lead agent needs a person.
_Avoid_: Blocked, permission

**Idle**:
The Agent status when the Lead agent is not Running, Thinking, or Waiting.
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
A named placeholder in a Presence template whose value comes from Orca's public plugin API or user text. The user chooses which variables to publish.
_Avoid_: Token, placeholder

**Reporting period**:
The time window used by historical metrics. Live Agent status and current-session variables remain snapshots regardless of the Reporting period.
_Avoid_: Session, current status

**Recent session**:
The newest session record returned by Orca's local Agent Session History API. It may not represent sessions on remote hosts, and its history may be capped.
_Avoid_: Focused session, global session total

**Discord application**:
The Discord app that owns this presence. Its ID is the only identifier presence uses.
_Avoid_: Bot, webhook, token, client secret

**Local Discord**:
The Discord desktop client on this machine.
_Avoid_: Discord web, Orca
