# Host facts stop where the Orca API stops

Focused workspace, branch, worktree, and agents come from the documented host API. Git remote, owner, visibility, and the open file are not on that API as of host API 1.10.

Local git is used only when the workspace is on this machine (`hostId` local or null, and not a WSL path). Otherwise those fields stay empty. File variables stay empty rather than calling a guessed editor method. `orca plugin validate` fails the plugin if a `host.call` name does not exist.

Scraping a terminal or calling GitHub to fill the gaps was rejected: both invent facts the host did not give us, and a network probe would leak the remote.
