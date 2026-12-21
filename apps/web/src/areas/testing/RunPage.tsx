import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import { showInDock } from "@/dock/ask";
import type { TestRun } from "@/generated/TestRun";
import type { TestSession } from "@/generated/TestSession";
import { AreaBar, Button, Dot, NumberField, Spinner } from "@/kit";
import { Check, Eye, Hammer, Pause, Play, Sparkles } from "@/kit/icons";
import { cn, plural } from "@/lib/utils";
import { FlowMap } from "./FlowMap";
import {
  counts,
  isActive,
  MAX_PARALLEL,
  type Stage,
  savedParallel,
  saveParallel,
  stageOf,
} from "./model";
import { RunMenu } from "./RunMenu";
import { type Open, TicketDialog } from "./Tickets";

/** While the plan agent has not named the run yet. */
export function Naming({ className }: { className?: string }) {
  return <span className={cn("animate-breathe text-faint", className)}>Naming the run…</span>;
}

/**
 * A run (`#/testing/run/<id>`) as one map: goals → tests → the problems they found → the fixes.
 * On top: the step the run is at, what to do next, and its counts. A box opens its ticket in a
 * pop-up over the map.
 */
export function RunPage({ run }: { run: TestRun }) {
  const [open, setOpen] = useState<Open | null>(null);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AreaBar
        tabs={<Stages run={run} />}
        actions={
          <>
            <Counts run={run} />
            <span aria-hidden className="h-5 w-px bg-line" />
            <Controls run={run} />
            <RunMenu run={run} />
          </>
        }
      />
      {run.stopped ? (
        <p className="shrink-0 border-b border-warn/40 bg-warn/10 px-4 py-1.5 text-xs text-warn">
          It stopped early: {run.stopped}
        </p>
      ) : null}
      {isActive(run.plan) ? (
        <AgentNote session={run.plan}>
          The plan agent is looking at the game and writing the tests. They show here as they land.
        </AgentNote>
      ) : isActive(run.sort) ? (
        <AgentNote session={run.sort}>
          An agent is checking each problem against your game plan and the game: a real bug, meant
          to be, couldn't repeat, or a question for you. Then it plans the fixes, in a safe order.
        </AgentNote>
      ) : null}
      <FlowMap run={run} onOpen={setOpen} />
      <TicketDialog run={run} open={open} onOpen={setOpen} onClose={() => setOpen(null)} />
    </div>
  );
}

const STAGES: [Stage, string][] = [
  ["plan", "Planning"],
  ["play", "Playing"],
  ["sort", "Planning fixes"],
  ["fix", "Fixing"],
  ["done", "All fixed"],
];

/** The steps a run goes through, joined by a thin line, the one it is at lit up. */
function Stages({ run }: { run: TestRun }) {
  const now = STAGES.findIndex(([s]) => s === stageOf(run));
  const working = !run.going?.paused && (!!run.going || isActive(run.plan) || isActive(run.sort));
  return (
    <ol aria-label="Where the run is" className="flex shrink-0 items-center gap-2">
      {STAGES.map(([id, label], i) => (
        <li
          key={id}
          aria-current={i === now ? "step" : undefined}
          className="flex items-center gap-2 text-xs whitespace-nowrap"
        >
          {i > 0 ? (
            <span aria-hidden className={cn("h-px w-5", i <= now ? "bg-ok/50" : "bg-line-2")} />
          ) : null}
          <span
            aria-hidden
            className={cn(
              "grid size-4 shrink-0 place-items-center rounded-full",
              i < now && "bg-ok/15 text-ok",
              i === now && "bg-iris/20 ring-1 ring-iris/60",
              i > now && "ring-1 ring-line-2",
            )}
          >
            {i < now ? <Check className="size-2.5" /> : null}
            {i === now ? <Dot tone="iris" live={working} /> : null}
          </span>
          <span
            className={cn(
              i < now && "text-faint",
              i === now && "font-semibold text-fg",
              i > now && "text-faint",
            )}
          >
            {id === "done" && run.found.length === 0 && i === now ? "Done" : label}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The run in numbers: a number to read, its word quiet beside it. Playing and Needs you only when there are some. */
function Counts({ run }: { run: TestRun }) {
  const c = counts(run);
  const items: [string, number, string][] = [
    ["playing", c.playing, "text-iris"],
    ["played", c.played, "text-fg"],
    ["problems", c.found, c.found ? "text-bad" : "text-fg"],
    ["need you", c.needYou, "text-warn"],
    ["fixed", c.fixed, c.fixed ? "text-ok" : "text-fg"],
  ];
  return (
    <div className="flex items-baseline gap-4">
      {items
        .filter(([label, n]) => n > 0 || !["playing", "need you"].includes(label))
        .map(([label, n, color]) => (
          <div key={label} className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className={cn("text-md font-semibold tabular-nums", color)}>{n}</span>
            <span className="text-xs text-faint">{label}</span>
          </div>
        ))}
    </div>
  );
}

type Act = "run" | "fix" | "plan" | "pause" | "resume";

/** Run with how many at a time, Pause and Resume (with how many at a time), Plan the fixes, Start fixing. */
function Controls({ run }: { run: TestRun }) {
  const project = useProjectId();
  const [parallel, setParallel] = useState(() => savedParallel("play"));
  const [fixParallel, setFixParallel] = useState(() => savedParallel("fix"));
  const [busy, setBusy] = useState<Act | null>(null);
  const c = counts(run);
  const toPlay = c.tests - c.played;
  const sorting = isActive(run.sort);
  const resumeJob = run.going?.job === "fix" ? "fix" : "play";
  /** How many play (or fix) at a time, kept for next time. */
  const atATime = (job: "play" | "fix") => (
    <NumberField
      label="At a time"
      value={job === "fix" ? fixParallel : parallel}
      min={1}
      max={MAX_PARALLEL}
      onCommit={(n) => {
        (job === "fix" ? setFixParallel : setParallel)(n);
        saveParallel(job, n);
      }}
      className="w-[104px]"
    />
  );
  const act = async (what: Act) => {
    if (!project) return;
    setBusy(what);
    const ref = { project, run: run.id };
    try {
      if (what === "pause") await rpc("tests.pause", ref);
      else if (what === "resume")
        await rpc("tests.resume", {
          ...ref,
          parallel: resumeJob === "fix" ? fixParallel : parallel,
        });
      else if (what === "plan") await rpc("tests.plan_fixes", ref);
      else if (what === "fix")
        await rpc("tests.run", { ...ref, job: "fix", parallel: fixParallel });
      else await rpc("tests.run", { ...ref, job: "play", parallel });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (run.going?.paused)
    return (
      <div className="flex items-center gap-2">
        {atATime(resumeJob)}
        <Button
          variant="primary"
          icon={Play}
          loading={busy === "resume"}
          onClick={() => act("resume")}
        >
          Resume
        </Button>
      </div>
    );

  if (run.going)
    return (
      <Button icon={Pause} loading={busy === "pause"} onClick={() => act("pause")}>
        Pause
      </Button>
    );

  return (
    <div className="flex items-center gap-2">
      {toPlay > 0 ? (
        <>
          {atATime("play")}
          <Button
            variant={c.played ? "default" : "primary"}
            icon={Play}
            loading={busy === "run"}
            onClick={() => act("run")}
          >
            {c.played ? `Play the other ${toPlay}` : `Play ${plural(toPlay, "test")}`}
          </Button>
        </>
      ) : null}
      {sorting ? (
        <AgentLink session={run.sort} label="Planning the fixes…" />
      ) : c.unsorted > 0 && c.played > 0 ? (
        <Button
          variant="iris"
          icon={Sparkles}
          loading={busy === "plan"}
          onClick={() => act("plan")}
        >
          Plan the fixes · {c.unsorted}
        </Button>
      ) : null}
      {!sorting && c.toFix > 0 && run.fixes.length > 0 ? (
        <>
          {atATime("fix")}
          <Button
            variant="primary"
            icon={Hammer}
            loading={busy === "fix"}
            onClick={() => act("fix")}
          >
            Start fixing · {plural(c.toFix, "bug")}
          </Button>
        </>
      ) : null}
    </div>
  );
}

function AgentLink({ session, label }: { session: TestSession | undefined; label: string }) {
  const project = useProjectId();
  return (
    <Button
      variant="ghost"
      icon={Eye}
      onClick={() => project && session && showInDock(project, `session:${session.session}`)}
    >
      {label}
    </Button>
  );
}

/** An agent at work, with a way to watch it. */
function AgentNote({
  session,
  children,
}: {
  session: TestSession | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-iris/30 bg-iris/8 px-4 py-2 text-sm">
      <Spinner className="size-4 text-iris" />
      <span className="min-w-0 flex-1 text-muted">{children}</span>
      <AgentLink session={session} label="Watch it" />
    </div>
  );
}
