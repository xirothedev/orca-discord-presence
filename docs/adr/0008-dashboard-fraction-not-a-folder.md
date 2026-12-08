# The default card is the dashboard fraction, not a workspace name

Orca runs agents in many folders at once, so the default presence line will be the Agent Dashboard Working count over Working plus Done. A workspace name appears only when a template asks for it. That line waits until the host API exposes the counts. Until then the shipped details template stays `Working on {workspace}`.

Cost, secrets, paths, session ids, and message text never appear, even in a custom template. Token total is opt-in and stays empty until a host method returns the combined all-time number. Reading `orca-stats.json` or the provider usage files was rejected: ADR-0003 already stops host facts where the API stops.
