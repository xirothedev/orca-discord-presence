# The small image is the user's asset, not a downloaded logo

The default image policy in this decision is superseded by ADR-0014.

The small image is an asset key the user uploaded on their own Discord application. A viewed-harness key wins when one is set. Otherwise the static key is used, including when no harness is in front. No key at all means no badge. Downloading or shipping coding-agent logos was rejected: Discord cannot show a local file, the application id is the user's, and those marks are not ours to copy.
