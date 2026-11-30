# Presence is published from a trusted worker

Presence has to reach local Discord, which is a socket on this machine. A sandboxed panel cannot open that socket, and a second companion process would be another install. The plugin is a trusted worker with `workspace:read`, `agent:read`, `settings:own`, and `storage:own` only.

That approval is the hard part to reverse: raising or lowering the execution profile asks the person to approve the plugin again. A panel remains a poor fit even if one is added later, because the panel still could not own the socket.
