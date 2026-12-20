import { useState } from "react";
import { dragRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import type { TestRun } from "@/generated/TestRun";
import type { TestsState } from "@/generated/TestsState";
import { AreaBar, Button, Card, EmptyState, Segmented, Status } from "@/kit";
import { cn, plural } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { AskBox, type Sent } from "../shared/AskBox";
import { PictureCard } from "../shared/PictureCard";
import { counts, runDay, runDir, runName, runPath, runStand, type Stand, testStand } from "./model";
import { RunMenu } from "./RunMenu";
import { Naming } from "./RunPage";
import { STARTER_GROUPS, starterArt } from "./starters";

type Page = "start" | "runs";

const PAGES: { value: Page; label: string }[] = [
  { value: "start", label: "Start" },
  { value: "runs", label: "Runs" },
];

/**
 * Testing's home (`#/testing`), laid out like Studio's: Start (say what to test, or pick a ready
 * starter) and Runs (a card per run). Starting makes the run and its plan agent, and opens the run.
 */
export function Home({ tests }: { tests: TestsState }) {
  const project = useProjectId();
  const navigate = useApp((s) => s.navigate);
  const [page, setPage] = useState<Page>(tests.runs.length ? "runs" : "start");
  const start = async (ask: string) => {
    if (!project) return;
    const run = await rpc("tests.start", { project, ask });
    navigate("testing", runPath(run.id));
  };
  return (
    <>
      <AreaBar
        tabs={<Segmented size="sm" label="Show" value={page} onChange={setPage} options={PAGES} />}
      />
      <div className="min-h-0 flex-1 overflow-auto bg-bg-2">
        <div className="mx-auto grid max-w-[1260px] gap-8 px-7 pt-8 pb-16">
          {page === "start" ? (
            <section className="grid gap-5">
              <h2 className="font-semibold text-fg text-lg tracking-tight">
                What should the agents test?
              </h2>
              <Card className="p-3">
                <AskBox
                  rows={2}
                  className="border-0 shadow-none"
                  placeholder="Say what to test: the shop on small phones, the first five minutes…"
                  onSend={({ message }: Sent) => start(message)}
                />
              </Card>
              {STARTER_GROUPS.map((g) => (
                <div key={g.label} className="grid gap-2.5">
                  <h3 className="font-medium text-2xs text-faint uppercase tracking-wider">
                    {g.label}
                  </h3>
                  <div
                    className={cn(
                      "grid gap-3",
                      g.big
                        ? "grid-cols-[repeat(auto-fill,minmax(260px,1fr))]"
                        : "grid-cols-[repeat(auto-fill,minmax(180px,1fr))]",
                    )}
                  >
                    {g.starters.map((s) => (
                      <PictureCard
                        key={s.id}
                        art={starterArt(s.id)}
                        name={s.name}
                        summary={s.summary}
                        big={g.big ?? false}
                        onClick={() => void start(s.ask)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </section>
          ) : (
            <section className="grid gap-4">
              <h2 className="font-semibold text-fg text-lg tracking-tight">Test runs</h2>
              {tests.runs.length === 0 ? (
                <EmptyState
                  art="compass"
                  title="No test runs yet"
                  action={<Button onClick={() => setPage("start")}>Start a test</Button>}
                >
                  Pick what to test, and agents play the game and save what they find.
                </EmptyState>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
                  {tests.runs.map((r) => (
                    <RunCard key={r.id} run={r} />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function RunCard({ run }: { run: TestRun }) {
  const navigate = useApp((s) => s.navigate);
  const stand = runStand(run);
  const c = counts(run);
  const day = runDay(run.id);
  const name = runName(run);
  return (
    <div className="relative grid">
      <button
        type="button"
        onClick={() => navigate("testing", runPath(run.id))}
        {...dragRef(`file:${runDir(run.id)}`, (name ?? run.id).slice(0, 48))}
        className="grid grid-cols-[minmax(0,1fr)] content-start gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-left transition-colors hover:border-line-2"
      >
        <span className="flex items-center gap-2 pr-7">
          <Status word={stand.word} tone={stand.tone} live={stand.live} />
          {day ? <span className="ml-auto text-2xs text-faint">{day}</span> : null}
        </span>
        <b className="truncate text-md">{name ?? <Naming className="font-medium" />}</b>
        {run.ask !== name ? <p className="line-clamp-2 text-sm text-muted">{run.ask}</p> : null}
        <Progress run={run} />
        <span className="text-2xs text-faint tabular-nums">
          {plural(c.tests, "test")} · {c.played} played · {c.found} found · {c.fixed} fixed
        </span>
      </button>
      <div className="absolute top-3 right-3">
        <RunMenu run={run} withOpen />
      </div>
    </div>
  );
}

/** How far the run is, as one bar: clean or fixed, found problems, playing, didn't finish. */
const BAR: [Stand["kind"][], string][] = [
  [["clean", "fixed"], "bg-ok"],
  [["found"], "bg-warn"],
  [["playing"], "bg-iris animate-breathe"],
  [["paused", "stopped"], "bg-line-2"],
];

function Progress({ run }: { run: TestRun }) {
  const kinds = run.tests.map((t) => testStand(run, t).kind);
  return (
    <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-surface-3">
      {BAR.map(([of, color]) => {
        const n = kinds.filter((k) => of.includes(k)).length;
        return n ? <i key={color} className={color} style={{ flex: n }} /> : null;
      })}
      <i style={{ flex: kinds.filter((k) => k === "waiting").length }} />
    </div>
  );
}
