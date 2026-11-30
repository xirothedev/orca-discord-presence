# Ignore patterns and the allowlist are newline strings

Orca settings are string, number, integer, or boolean. There is no array type. Suppressed-workspace patterns and the allowlist are multiline strings, one glob per line, parsed into lists in the worker.

A JSON array in storage was rejected: the person edits these in Orca Settings, and storage would hide them. When Orca grows an array setting type, the manifest can change without renaming the keys.
