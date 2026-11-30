# Public metadata is opt-in, and Presence uses supported profile fields

The image policy in this decision is superseded by ADR-0014.

## Context

Discord shows a small number of fields, while Orca's public plugin API exposes useful metadata such as session titles, identifiers, workspace paths, and Agent tasks. Those values may identify a person's work. Discord Rich Presence also supports image and text links, timestamps, party metadata, and buttons. Join and spectate secrets need a real action in the receiving app.

## Decision

Expose documented public Host API values as Presence variables. The user decides which variables a template publishes. Do not read credentials, private transcripts, provider usage files, or internal Orca state. Recent session tokens are available only as the most recent record from local, bounded Agent Session History; they are not a global token total.

Configure the supported profile fields, including image and text URLs, timestamps, party metadata, instance, and at most two buttons. Images may be Discord asset keys or user-supplied public URLs. Do not fetch or bundle Agent logos. Do not send join or spectate secrets until Orca can perform the corresponding action.

## Consequences

Templates are an explicit publication choice. Variable help and preview must name each value's source and coverage. Recent session data can be local-only or truncated. The image URL option extends ADR-0009; its rule against downloading or bundling Agent logos remains.
