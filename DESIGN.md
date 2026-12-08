# Discord Presence Panel

The Orca sidebar panel configures the Discord Presence without requiring users to edit raw JSON.

## Structure

- **Overview**: Discord IPC connection state, data coverage, current Presence preview, and quick enable/reconnect actions.
- **Fields**: editable templates for Details, State, image text, image links, timestamps, party metadata, and up to two buttons.
- **Variables**: searchable variable list with value source and availability notes. Variables are opt-in through the templates.
- **Statistics**: Reporting period, custom day count, and a note that live Agent values do not change with the period.
- **Agent images**: default Lead agent images can be disabled or overridden with uploaded Discord asset keys.

## Interaction

- Keep fields labeled and grouped by their Discord field name.
- Changes save through Orca plugin settings; preview updates from the same configuration.
- Show field validation next to the field and distinguish missing data from numeric zero.
- Show Partial or Unknown coverage beside aggregate values when the host API cannot prove a complete snapshot.
- Use Orca's components panel controls; do not add custom CSS or an external UI package.
- The status-bar item is the connection shortcut. The panel remains the detailed configuration surface.

## Presence defaults

- Details shows the Working, Waiting, and Blocked agent counts, or an unavailable message when the counts are unknown.
- State shows the Lead agent and its status.
- The large image is Orca artwork. The small image represents the Lead agent, not the viewed harness. A custom asset key or image URL takes precedence over the default image; mappings accept uploaded asset keys only.
- Two default buttons link to Orca and this plugin. An allowed repository button takes the first slot.
- Party size shows Working / total observed Agents only with complete coverage and a nonzero total. It is a status ratio, not a capacity. A manual party maximum overrides it.
- The default has no end timestamp or countdown.
- Repository and workspace identifiers are available as variables but are not in the shipped template.
- Join and spectate secrets are not configured or sent.
