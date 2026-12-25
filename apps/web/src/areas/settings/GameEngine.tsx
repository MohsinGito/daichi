import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useStartServer } from "@/areas/play/RunState";
import { playedIn } from "@/areas/shared/engine/Elsewhere";
import { EnginePicker } from "@/areas/shared/engine/EnginePicker";
import {
  TeachButton,
  TeacherButton,
  type Teaching,
  useTeaching,
} from "@/areas/shared/engine/Teach";
import { rpc } from "@/data/core";
import { useElsewhere, whatWorks } from "@/data/engine";
import { useRpc } from "@/data/queries";
import type { EnginePack } from "@/generated/EnginePack";
import type { ProjectSummary } from "@/generated/ProjectSummary";
import { Badge, Button, Card, Dialog, Spinner } from "@/kit";
import { Check, Undo2 } from "@/kit/icons";
import { usePlay } from "@/stores/play";
import { Group } from "./common";

/** Where what Daichi knows about the engine is from. */
function origin({ id, folder, from, can }: EnginePack): string {
  if (!id) return "You and your agent pick it when you start building.";
  if (from) return `From ${from}`;
  if (folder) return "Set up by your agent, kept in this game's folder";
  return can.length > 0 ? "Comes with Daichi" : "";
}

/** This game's engine: what works with it, adding to that, another one, and the one before. */
export function GameEngine({ project }: { project: ProjectSummary }) {
  const { engine } = project;
  const teaching = useTeaching();
  const { stop } = useStartServer();
  const list = useRpc("engine.list", { path: project.root });
  const { refetch } = list;
  // Asked again when the engine changes, here or by an agent.
  const which = [engine.id, engine.from, engine.folder].join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: another engine, another list
  useEffect(() => void refetch(), [which, refetch]);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const before = list.data?.before;
  const elsewhere = useElsewhere();
  const { works, missing } = whatWorks(engine);

  /** Gives the game another engine. A game that runs stops: it starts with the new one. */
  const give = async (change: () => Promise<ProjectSummary>) => {
    setBusy(true);
    try {
      const { engine } = await change();
      usePlay.getState().setPlaying(false);
      stop();
      setPicking(false);
      toast.success(`This game is made with ${engine.label} now`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Group title="Engine">
      <Card className="grid divide-y divide-line">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5">
          <div className="grid min-w-0 flex-1 basis-40 gap-0.5">
            <span className="flex items-center gap-2 font-medium text-fg">
              {engine.id ? engine.label : "Not picked yet"}
              {list.data?.version ? ` ${list.data.version}` : ""}
              {engine.dimensions.length > 0 ? (
                <Badge>{engine.dimensions.join(" and ").toUpperCase()}</Badge>
              ) : null}
            </span>
            {origin(engine) ? <span className="text-xs text-faint">{origin(engine)}</span> : null}
            {engine.problem ? (
              <span className="text-xs break-words text-bad">{engine.problem}</span>
            ) : null}
          </div>
          {before ? (
            <Button
              variant="ghost"
              icon={Undo2}
              disabled={busy}
              onClick={() => void give(() => rpc("engine.back", { project: project.id }))}
            >
              Go back to {before.label}
              {before.from && before.label === engine.label ? ` from ${before.from}` : ""}
            </Button>
          ) : null}
          <Button
            onClick={() => {
              setPicked(null);
              setPicking(true);
            }}
          >
            {engine.id ? "Change" : "Pick one"}
          </Button>
        </div>
        {engine.can.length > 0 ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-4 py-3.5 text-sm text-fg">
            {works.map((what) => (
              <span key={what} className="inline-flex items-center gap-1.5">
                <Check aria-hidden className="size-3.5 text-ok" />
                {what}
              </span>
            ))}
          </div>
        ) : null}
        {elsewhere ? (
          <p className="px-4 py-3.5 text-sm text-muted">
            Daichi can't run {elsewhere} games yet. {playedIn(elsewhere)}
          </p>
        ) : teaching && teaching.at !== "done" ? (
          <TeachingRow teaching={teaching} />
        ) : engine.can.length > 0 && missing.length > 0 ? (
          <div className="flex items-center gap-4 px-4 py-3.5 text-sm">
            <p className="min-w-0 flex-1 text-muted">Not yet: {missing.join(", ").toLowerCase()}</p>
            {engine.folder ? <TeachButton missing={missing}>Add more</TeachButton> : null}
          </div>
        ) : null}
      </Card>
      <Dialog
        open={picking}
        onOpenChange={setPicking}
        title="What is this game made with?"
        description="Your game's files stay as they are, and you can go back."
        className="w-[min(640px,94vw)]"
        footer={
          <Button
            variant="primary"
            loading={busy}
            disabled={!picked}
            onClick={() =>
              picked && void give(() => rpc("engine.use", { project: project.id, pick: picked }))
            }
          >
            Use it
          </Button>
        }
      >
        <EnginePicker
          choices={list.data?.choices ?? []}
          value={picked}
          onChange={setPicked}
          start={engine.dimensions[0]}
        />
      </Dialog>
    </Group>
  );
}

/** Daichi doesn't know the engine, or an agent is on it. */
function TeachingRow({ teaching }: { teaching: Teaching }) {
  const busy = teaching.at === "working" || teaching.at === "moment";
  return (
    <div className="flex items-center gap-2 px-4 py-3.5 text-sm">
      {busy ? <Spinner className="shrink-0 text-iris-2" /> : null}
      <p role="status" className="min-w-0 flex-1 text-fg">
        {teaching.says}
      </p>
      {teaching.at === "unknown" ? (
        <TeachButton>Teach it</TeachButton>
      ) : (
        <TeacherButton {...teaching} />
      )}
    </div>
  );
}
