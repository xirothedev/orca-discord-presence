# Lead agent status keeps the public Blocked state

## Context

ADR-0007 maps Orca's four public agents.list states onto four template labels, sending both `blocked` and `waiting` to `Waiting`. V1 publishes every public field as an opt-in variable. Collapsing `blocked` into `Waiting` would hide a public state that the user can choose to publish.

## Decision

`{lead_agent_status}` reports the public state verbatim: Running, Waiting, Blocked, or Idle. The focused Agent status used by legacy templates and idle detection keeps ADR-0007's four labels; there, `blocked` still renders as Waiting. Thinking remains reserved for a future host field.

## Consequences

Templates can now distinguish a Blocked Lead agent from a Waiting one. This supersedes only the Lead-agent part of ADR-0007; its mapping for focused Agent status stays in force. The variable catalog and GLOSSARY describe both surfaces.
