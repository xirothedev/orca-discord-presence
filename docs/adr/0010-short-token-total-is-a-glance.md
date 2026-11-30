# The short token total is a glance, not a second source

`{token_total}` stays the raw count. `{token_total_short}` is that same count with a `k`, `m`, `b`, or `t` suffix: one decimal when the scaled number is under 100, otherwise none, half up, and a dot for the decimal. Under 1,000 there is no suffix. Both stay empty until Orca sends the count, so the short form cannot invent `500m`. Rounding `{token_total}` itself was rejected because a template would then lose the exact number.
