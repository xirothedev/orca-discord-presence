# Agent status is four labels, and Thinking is reserved

Templates speak Running, Thinking, Waiting, and Idle. Orca reports `working`, `blocked`, `waiting`, and `done`. Those map to Running, Waiting, Waiting, and Idle. Thinking is a real label, but nothing in host API 1.10 sets it.

Guessing Thinking from terminal text was rejected. It would flicker and would treat one agent's wording as a fact. A future host field can map onto Thinking without renaming the labels people already use in templates.

## Superseded in part

ADR-0013 adds a distinct Blocked label for the Lead agent's public agents.list state. The four-label rule still governs the focused Agent status used by legacy templates and idle detection.
