import { useState } from "react";
import { toast } from "sonner";
import { SHOWN_AREAS } from "@/app/areas";
import { useGameTabs } from "@/app/gameTabs";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import { runJob } from "@/dock/ask";
import { Button, Card, Field, Input, Switch, Textarea } from "@/kit";
import { Sparkles } from "@/kit/icons";
import { useApp } from "@/stores/app";
import { tabShown, usePreferences } from "@/stores/preferences";
import { Group, SettingRow } from "./common";

/** Settings · Tabs: which tabs the left rail shows, and a new tab an agent makes. */
export function TabsSettings() {
  const { tabs, set } = usePreferences();
  const gameTabs = useGameTabs().flatMap((g) => g.tabs);
  const rows = [
    ...SHOWN_AREAS.filter((a) => a.group !== "game" && a.group !== "system"),
    ...gameTabs,
  ];
  return (
    <>
      <Group title="On the left" description="Turn a tab off to hide it. Play is always there.">
        <Card className="grid divide-y divide-line">
          {rows.map((t) => {
            const Icon = t.icon;
            return (
              <SettingRow key={t.id} icon={<Icon className="size-4 text-muted" />} title={t.label}>
                <Switch
                  label={t.label}
                  checked={tabShown(tabs, t.id)}
                  disabled={t.id === "play"}
                  onChange={(on) => set({ tabs: { ...tabs, [t.id]: on } })}
                />
              </SettingRow>
            );
          })}
        </Card>
      </Group>
      <NewTab />
    </>
  );
}

/** A tab of the user's own: Daichi makes the empty tab, an agent builds what they asked for. */
function NewTab() {
  const project = useProjectId();
  const navigate = useApp((s) => s.navigate);
  const [name, setName] = useState("");
  const [want, setWant] = useState("");
  const [busy, setBusy] = useState(false);
  const id = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const make = async () => {
    if (!project || !id) return;
    setBusy(true);
    try {
      await rpc("section.new", { project, id, name: name.trim() });
      navigate("section", [id]);
      await runJob({
        section: id,
        job: "create",
        title: `Make the ${name.trim()} tab`,
        task: want.trim(),
      });
      setName("");
      setWant("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Group title="New tab" description="Name it and say what it should show. An agent builds it.">
      {project ? (
        <Card className="grid gap-4 p-4">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Seasons" />
          </Field>
          <Field label="What should it show?">
            <Textarea
              rows={3}
              value={want}
              onChange={(e) => setWant(e.target.value)}
              placeholder="Each season's dates, rewards and how many players joined"
            />
          </Field>
          <Button
            variant="iris"
            className="justify-self-start"
            disabled={!id || !want.trim() || busy}
            onClick={() => void make()}
          >
            <Sparkles /> Make tab
          </Button>
        </Card>
      ) : (
        <p className="text-sm text-muted">Open a game to add a tab to it.</p>
      )}
    </Group>
  );
}
