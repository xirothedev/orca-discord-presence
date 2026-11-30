# A status bar item keeps the worker resident

Orca may stop a worker that has gone quiet, then start it again on the next event. Presence needs the IPC socket to stay up, or Discord drops it between events.

A contributed status bar item is the documented way to keep a worker running while the plugin is enabled. The item also shows whether presence is on, idle, or off. Polling from outside the worker is not available.
