# Discord Presence Panel

The Orca sidebar panel configures the Discord Presence without requiring users to edit raw JSON.

## Structure

- **Overview**: Discord IPC connection state, data coverage, current Presence preview, and quick enable/reconnect actions.
- **Fields**: editable templates for Details, State, image text, image links, timestamps, party metadata, and up to two buttons.
- **Variables**: searchable variable list with value source and availability notes. Variables are opt-in through the templates.
- **Statistics**: Reporting period, custom day count, and a note that live Agent values do not change with the period.
- **Agent images**: user-managed mapping from Orca Agent ids to Discord asset keys or public image URLs.

## Interaction

- Keep fields labeled and grouped by their Discord field name.
- Changes save through Orca plugin settings; preview updates from the same configuration.
- Show field validation next to the field and distinguish missing data from numeric zero.
- Show Partial or Unknown coverage beside aggregate values when the host API cannot prove a complete snapshot.
- Use Orca's components panel controls; do not add custom CSS or an external UI package.
- The status-bar item is the connection shortcut. The panel remains the detailed configuration surface.

## Presence defaults

- Details shows the current Working agent count.
- State shows the Lead agent and its status.
- The small image uses the user-mapped viewed harness image when available; the large image is optional. Mappings accept uploaded asset keys only.
- Repository and workspace identifiers are available as variables but are not in the shipped template.
- Join and spectate secrets are not configured or sent.
