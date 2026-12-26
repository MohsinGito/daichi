import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useScenariosState } from "@/areas/play/ScenarioTiles";
import { rpc } from "@/data/core";
import { type SessionLink, useProject, useProjectId, useSessionLinks } from "@/data/project";
import { runJob, showInDock } from "@/dock/ask";
import { Button, Dialog } from "@/kit";
import { Sparkles } from "@/kit/icons";

/*
 * Teaching Daichi an engine it doesn't know: an agent writes what Daichi needs in the game's own
 * folder (the job "Set up the engine" of the Play section), and the app offers more as it gets
 * there. Play and Settings say where that stands with the same words.
 */

/** Sessions whose end, or whose first moment, the user has seen. */
const useSeen = create<{ seen: string[] }>()(
  persist(() => ({ seen: [] as string[] }), { name: "daichi.taught" }),
);
const see = (key: string) => useSeen.setState((s) => ({ seen: [...s.seen, key].slice(-50) }));

/** The agent that last worked on this game's engine. */
export function useTeacher(): SessionLink | undefined {
  return useSessionLinks()?.find((s) => s.section === "play" && s.job === "engine" && !s.removed);
}

export interface Teaching {
  /**
   * `unknown`: Daichi doesn't know the engine and nobody is on it. The agent is `working`; `moment`:
   * it works on, and there is a first Scenario to play. It waits for the user (`asks`), `stopped`
   * half way or is `done`, and the user hasn't put that away yet.
   */
  at: "unknown" | "working" | "moment" | "asks" | "stopped" | "done";
  /** What the user reads. */
  says: string;
  /** The agent's session. */
  session: string | undefined;
  /** The Scenario to play, at `moment`. */
  scenario?: string | undefined;
}

/** Where teaching this game's engine stands, or null when there is nothing to say about it. */
export function useTeaching(): Teaching | null {
  const engine = useProject()?.engine;
  const page = useProject()?.config.run.client;
  const teacher = useTeacher();
  const scenarios = useScenariosState()?.scenarios ?? [];
  const seen = useSeen((s) => s.seen);
  if (!engine) return null;
  const name = engine.id ? engine.label : "this game's engine";
  const known = engine.known || engine.can.length > 0;
  const session = teacher?.id;
  // An engine of Daichi's own, picked since, has nothing to do with that agent.
  if (teacher && (engine.folder || !known)) {
    if (teacher.status === "running" || teacher.status === "checking") {
      const first = scenarios.every((s) => (s.modified ?? 0) > teacher.started)
        ? scenarios[0]?.id
        : undefined;
      return first && engine.can.includes("scenario") && !seen.includes(`${session}/moment`)
        ? { at: "moment", says: "The first moment is ready", session, scenario: first }
        : { at: "working", says: `Your agent is teaching Daichi ${name}`, session };
    }
    if (!seen.includes(teacher.id)) {
      // One that stopped and whose chat was opened since waits too, with nothing it asks.
      if (teacher.status === "waiting" && teacher.question)
        return { at: "asks", says: "Your agent is waiting for you", session };
      if (teacher.status !== "done")
        return { at: "stopped", says: "Your agent stopped half way", session };
      if (known) return { at: "done", says: `Daichi knows ${name} now`, session };
    }
  }
  // An empty folder without an engine has nothing to teach yet.
  if (known || (!engine.id && !page)) return null;
  return { at: "unknown", says: `Daichi doesn't know ${name} yet`, session: undefined };
}

/** The user has seen where it stands: a first moment, or that the agent ended. */
export function seeTeaching({ at, session }: Teaching) {
  see(at === "moment" ? `${session}/moment` : (session ?? ""));
}

/** What to press while an agent works on the engine, asks or stopped: its chat. */
export function TeacherButton({ at, session }: Teaching) {
  const project = useProjectId();
  const [busy, setBusy] = useState(false);
  if (!project || !session) return null;
  const open = () => showInDock(project, `session:${session}`, { id: session });
  const goOn = async () => {
    setBusy(true);
    try {
      await rpc("session.reply", {
        project,
        id: session,
        text: "Go on where you stopped.",
        mentions: [],
      });
      open();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return at === "stopped" ? (
    <Button size="sm" variant="ghost" icon={Sparkles} loading={busy} onClick={() => void goOn()}>
      Go on
    </Button>
  ) : (
    <Button size="sm" variant="ghost" onClick={open}>
      {at === "asks" ? "Answer" : "See how it goes"}
    </Button>
  );
}

/**
 * Puts an agent on this game's engine, once the user has read what that means: from nothing, or to
 * add `missing` to what works already.
 */
export function TeachButton({ missing, children }: { missing?: string[]; children: ReactNode }) {
  const engine = useProject()?.engine;
  const page = useProject()?.config.run.client;
  const [open, setOpen] = useState(false);
  if (!engine) return null;
  const name = engine.id ? engine.label : "this game's engine";
  const start = () => {
    setOpen(false);
    void runJob({
      section: "play",
      job: "engine",
      title: `Teach Daichi ${name}`,
      task: missing
        ? `Add to what Daichi can do with ${name} in this game, as far as it can: ${missing.join(", ")}. What works already is in \`.daichi/engine/\`; the skill \`daichi-bring-engine\` says how to add to it.`
        : "",
    });
  };
  return (
    <>
      <Button size="sm" variant="iris" icon={Sparkles} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={missing ? `Add more for ${name}` : `Teach Daichi ${name}`}
        className="w-[min(440px,92vw)]"
        footer={
          <Button variant="iris" icon={Sparkles} onClick={start}>
            {children}
          </Button>
        }
      >
        <div className="grid gap-2 p-4 text-base text-muted">
          {missing ? (
            <p>
              Your agent adds what {name} allows of this: {missing.join(", ").toLowerCase()}.
            </p>
          ) : (
            <p>
              Your agent works on it for about 15 to 25 minutes. First you get one moment of your
              game to jump to, then pause, live values and more.
            </p>
          )}
          {page ? <p>You can keep playing meanwhile.</p> : null}
        </div>
      </Dialog>
    </>
  );
}
