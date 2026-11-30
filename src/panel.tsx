// No build step: Orca strips the types and compiles this JSX when the panel opens.
import {
  Badge,
  Button,
  Callout,
  Card,
  Collapsible,
  Heading,
  Input,
  KeyValue,
  plugin,
  Row,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
  atom,
  on,
  read,
  set,
  settings,
  type PanelContext,
} from "orca";
import type { PresencePreviewPayload } from "./protocol";
import { PRESENCE_VARIABLES } from "./presence-variables";

const preview = atom<PresencePreviewPayload | null>(null);
const values = atom<Record<string, unknown>>({});
const search = atom("");

type SettingValue = string | number | boolean;

function str(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  return typeof value === "string" ? value : "";
}

function bool(source: Record<string, unknown>, key: string): boolean {
  return source[key] === true;
}

function num(
  source: Record<string, unknown>,
  key: string,
  fallback: number,
): number {
  const value = source[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function save(key: string, value: SettingValue): void {
  void settings
    .set(key, value)
    .then(() => set(values, { ...read(values), [key]: value }))
    .catch(() => undefined);
}

async function refresh(): Promise<void> {
  const all = await settings.get();
  set(values, all);
  try {
    set(preview, await plugin.request("presence.preview"));
  } catch {
    // The worker will post a preview when it starts.
  }
}

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(
    plugin.on("presence.changed", (payload) => set(preview, payload)),
    settings.onDidChange(() => void refresh()),
    on("agent.status.changed", () => {
      void plugin
        .request("presence.preview")
        .then((next) => set(preview, next))
        .catch(() => undefined);
    }),
  );
  void refresh();
}

export default function Panel() {
  const current = read(values);
  const currentPreview = read(preview);
  const activity = currentPreview?.activity ?? null;
  const query = read(search).trim().toLowerCase();
  const variables = PRESENCE_VARIABLES.filter(
    (variable) =>
      !query ||
      variable.key.toLowerCase().includes(query) ||
      variable.label.toLowerCase().includes(query),
  );

  return (
    <Stack gap="md">
      <Row justify="between">
        <Heading>Discord Presence</Heading>
        <Row gap="xs">
          <Badge
            tone={
              currentPreview?.connection === "connected" ? "success" : "warning"
            }
          >
            {currentPreview?.connection ?? "connecting"}
          </Badge>
          <Badge
            tone={
              currentPreview?.coverage === "partial" ? "warning" : "neutral"
            }
          >
            {currentPreview?.coverage ?? "unknown"} coverage
          </Badge>
        </Row>
      </Row>
      <Text muted size="xs">
        Live status is a snapshot. Historical values use the reporting period
        below.
      </Text>
      <Row gap="xs">
        <Button
          icon="refresh"
          variant="ghost"
          onPress={() => void plugin.request("presence.reconnect")}
        >
          Reconnect
        </Button>
        <Button
          icon={bool(current, "enabled") ? "pause" : "play"}
          variant="ghost"
          onPress={() => void plugin.request("presence.toggle")}
        >
          {bool(current, "enabled") ? "Disable" : "Enable"}
        </Button>
      </Row>
      <Callout tone="neutral" title="Opt-in publishing">
        Only templates you fill are sent to Discord. Session ids, paths, and
        token counts are local metadata; a session title can be the start of its
        first message. Recent session tokens are not a global token total.
      </Callout>
      <Card title="Preview" description="The next activity queued for Discord.">
        <KeyValue
          items={[
            { label: "Details", value: activity?.details ?? "—" },
            { label: "State", value: activity?.state ?? "—" },
            { label: "Buttons", value: String(activity?.buttons?.length ?? 0) },
            {
              label: "Status",
              value: currentPreview?.suppressed
                ? (currentPreview.reason ?? "off")
                : "on",
            },
          ]}
        />
      </Card>
      <Collapsible
        title="Fields"
        description="Templates for the visible Discord fields."
      >
        <Stack gap="sm">
          <Input
            label="Details template"
            value={str(current, "detailsTemplate")}
            onChange={(value) => save("detailsTemplate", value)}
          />
          <Input
            label="State template"
            value={str(current, "stateTemplate")}
            onChange={(value) => save("stateTemplate", value)}
          />
          <Input
            label="Large image (asset key or URL)"
            value={str(current, "largeImage")}
            onChange={(value) => save("largeImage", value)}
          />
          <Input
            label="Large image text"
            value={str(current, "largeImageText")}
            onChange={(value) => save("largeImageText", value)}
          />
          <Input
            label="Small image (asset key or URL)"
            value={str(current, "smallImage")}
            onChange={(value) => save("smallImage", value)}
          />
          <Input
            label="Small image text"
            value={str(current, "smallImageText")}
            onChange={(value) => save("smallImageText", value)}
          />
          <Input
            label="Button 1 label"
            value={str(current, "buttonLabel")}
            onChange={(value) => save("buttonLabel", value)}
          />
          <Input
            label="Button 1 URL"
            value={str(current, "buttonUrl")}
            onChange={(value) => save("buttonUrl", value)}
          />
          <Input
            label="Button 2 label"
            value={str(current, "button2Label")}
            onChange={(value) => save("button2Label", value)}
          />
          <Input
            label="Button 2 URL"
            value={str(current, "button2Url")}
            onChange={(value) => save("button2Url", value)}
          />
          <Input
            label="Party id"
            value={str(current, "partyId")}
            onChange={(value) => save("partyId", value)}
          />
          <Input
            label="Party size"
            value={String(num(current, "partySize", 0))}
            onChange={(value) => save("partySize", Number(value) || 0)}
          />
          <Input
            label="Party max"
            value={String(num(current, "partyMax", 0))}
            onChange={(value) => save("partyMax", Number(value) || 0)}
          />
          <Input
            label="End timestamp offset (minutes, 0 = none)"
            value={String(num(current, "endTimestampMinutes", 0))}
            onChange={(value) =>
              save("endTimestampMinutes", Number(value) || 0)
            }
          />
          <Select
            label="Activity type"
            value={str(current, "activityType")}
            options={[
              { value: "playing", label: "Playing" },
              { value: "listening", label: "Listening" },
              { value: "watching", label: "Watching" },
              { value: "competing", label: "Competing" },
            ]}
            onChange={(value) => save("activityType", value)}
          />
          <Select
            label="Member list field"
            value={str(current, "statusDisplayType")}
            options={[
              { value: "name", label: "Name" },
              { value: "state", label: "State" },
              { value: "details", label: "Details" },
            ]}
            onChange={(value) => save("statusDisplayType", value)}
          />
          <Switch
            label="Show repository button"
            checked={bool(current, "showRepoButton")}
            onChange={(value) => save("showRepoButton", value)}
          />
        </Stack>
      </Collapsible>
      <Collapsible
        title="Statistics"
        description="Historical values follow the reporting period."
      >
        <Stack gap="sm">
          <Select
            label="Reporting period"
            value={str(current, "reportingPeriod")}
            options={[
              { value: "session", label: "Session" },
              { value: "today", label: "Today" },
              { value: "week", label: "Last 7 days" },
              { value: "month", label: "Last 30 days" },
              { value: "all", label: "All available" },
              { value: "custom", label: "Custom days" },
            ]}
            onChange={(value) => save("reportingPeriod", value)}
          />
          <Input
            label="Custom days"
            value={String(num(current, "customDays", 7))}
            onChange={(value) => save("customDays", Number(value) || 7)}
          />
          <KeyValue
            items={[
              {
                label: "Period",
                value: currentPreview?.variables.period_label ?? "",
              },
              {
                label: "Work time",
                value: currentPreview?.variables.work_time ?? "",
              },
              {
                label: "Agents used",
                value: currentPreview?.variables.agents_used ?? "",
              },
              {
                label: "Workspaces used",
                value: currentPreview?.variables.workspaces_used ?? "",
              },
              {
                label: "History",
                value: currentPreview?.variables.history_note ?? "",
              },
              {
                label: "Recent session",
                value: currentPreview?.variables.recent_session_title ?? "",
              },
              {
                label: "Recent tokens (local)",
                value:
                  currentPreview?.variables.recent_session_tokens_short ?? "",
              },
            ]}
          />
        </Stack>
      </Collapsible>
      <Collapsible
        title="Variables"
        description="Search the public Host API values."
      >
        <Stack gap="sm">
          <Input
            label="Search variables"
            type="search"
            value={read(search)}
            onChange={(value) => set(search, value)}
          />
          <KeyValue
            items={variables.map((variable) => ({
              label: "{" + variable.key + "}",
              value:
                (currentPreview?.variables[variable.key] || "—") +
                " · " +
                variable.source +
                " · " +
                variable.availability,
            }))}
          />
        </Stack>
      </Collapsible>
      <Collapsible
        title="Agent images"
        description="Map a harness id to an uploaded asset key."
      >
        <Stack gap="sm">
          <Text muted size="xs">
            One id=asset-key per line. URLs here are ignored.
          </Text>
          <Textarea
            label="Harness images"
            rows={4}
            value={str(current, "harnessImages")}
            onChange={(value) => save("harnessImages", value)}
          />
          <Input
            label="Discord Client ID"
            value={str(current, "clientId")}
            onChange={(value) => save("clientId", value)}
          />
        </Stack>
      </Collapsible>
    </Stack>
  );
}
