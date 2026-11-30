# Default Agent images and status ratio

## Context

The default Presence did not use images, buttons, or party data. Orca does not expose image URLs or an Agent capacity through its public plugin API. The person asked for Agent logos and chose Working / total Agents for the party display.

## Decision

Use public image URLs for the Orca artwork and the Lead agent. Pin Orca source URLs to a commit. Use public favicons where Orca has no standalone PNG. Do not fetch images in the plugin. Allow people to disable the default Agent images or override them with their own image or uploaded asset key. Brand names and marks belong to their owners.

Use the party size for Working / total observed Agents only when data coverage is complete and the total is nonzero. A manual party maximum overrides the ratio. Do not send join or spectate secrets. Keep the countdown off by default.

## Consequences

Discord fetches external images. Image availability depends on those hosts, and the image host can observe the request. A party ratio is not a capacity or an invitation. Custom buttons are limited to two Discord slots, and an allowed repository button takes precedence.
