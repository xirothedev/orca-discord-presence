# Unknown visibility does not count as public

The repository link is hidden unless the remote is HTTPS and either visibility is public or the remote matches the allowlist. The default is to suppress private remotes. Unknown is treated as not public, because the host cannot say, and we do not ask GitHub.

Showing every HTTPS remote was rejected: a private URL would land on a Discord profile. An unauthenticated visibility lookup was rejected for the same reason as ADR-0003.
