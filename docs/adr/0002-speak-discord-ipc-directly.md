# Speak Discord IPC from Node, not through a client library

The worker speaks Discord's local IPC protocol itself. `discord-rpc` and its native fallbacks were rejected so the plugin stays free of native addons and owns reconnect, the 15-second update gate, and a clean clear on deactivate.

The cost is that we maintain the frame format and socket search, including Windows pipes and Flatpak/Snap runtime paths. Swapping in a library later would be a rewrite of that boundary, not a dependency bump.
