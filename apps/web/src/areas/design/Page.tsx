import { Fragment, useEffect, useRef, useState } from "react";
import { dragRef, spotRef } from "@/data/attach";
import { useDocs, useJourney } from "@/data/project";
import { runJob } from "@/dock/ask";
import type { Journey } from "@/generated/Journey";
import type { JourneyStop } from "@/generated/JourneyStop";
import { Button, EmptyState, Segmented, Skeleton } from "@/kit";
import { LayoutGrid, Mic, Sparkles } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { BringBar } from "../directions/Top";
import { Lightbox } from "../study/parts";
import { Chapter, useRise } from "./Chapter";
import { Art, CheckCard } from "./Checks";
import { DesignTop } from "./DesignArea";
import {
  allChecks,
  PAGE_DIR,
  pageFile,
  pageJob,
  progress,
  stopState,
  tenChecks,
  topNumbers,
  waiting,
} from "./model";

export function interview() {
  void runJob({
    section: "game",
    job: "interview",
    title: "Interview me",
    task: "Ask me short questions, one at a time, from the question bank. Draft docs/brief.md and the GDD sections from my answers; leave them as draft.",
    ask: "Anything to start from? (a one-line pitch, a reference game, what you already know)",
  });
}

const stopEl = (id: string) => document.getElementById(`stop-${id}`);

/**
 * Design's home (`#/design`, a stop at `#/design/<stop>`): the game from start to end on one
 * scroll. The top, the journey line, the checks worth ten minutes, then a chapter per stop, with a
 * band where the built game stops. An agent writes it; Mosim draws what parses.
 */
export function Page({ stop }: { stop: string | undefined }) {
  const journey = useJourney();
  const docs = useDocs();
  const navigate = useApp((s) => s.navigate);
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);

  // Opened on a stop (a link, the journey line): scroll to it once the page is here.
  const loaded = !!journey?.head;
  useEffect(() => {
    if (loaded && stop) stopEl(stop)?.scrollIntoView({ block: "start" });
  }, [loaded, stop]);

  if (!journey || !docs)
    return (
      <>
        <DesignTop />
        <Skeleton lines={6} className="p-8" />
      </>
    );

  const go = (id: string) => {
    navigate("design", [id]);
    stopEl(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const onScroll = () => {
    const top = scroller.current?.getBoundingClientRect().top ?? 0;
    let current: string | null = null;
    for (const s of journey.stops) {
      const el = stopEl(s.id);
      if (el && el.getBoundingClientRect().top - top < 220) current = s.id;
    }
    setActive(current);
  };

  return (
    <div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
      <DesignTop />
      {journey.head ? (
        <div className="flex min-h-0 flex-1">
          <Outline journey={journey} active={active} onGo={go} />
          <div
            ref={scroller}
            onScroll={onScroll}
            className="min-h-0 min-w-0 flex-1 overflow-auto scroll-smooth"
          >
            <div className="mx-auto grid w-full max-w-[1240px] gap-10 px-7 pt-5 pb-16 @max-[560px]:px-3.5">
              <Top journey={journey} />
              <Line journey={journey} active={active} onGo={go} />
              <Ten journey={journey} />
              {journey.stops.map((s, i) => (
                <Fragment key={s.id}>
                  {journey.band === i ? <Band /> : null}
                  <Chapter stop={s} n={i + 1} />
                </Fragment>
              ))}
              <Foot journey={journey} />
            </div>
          </div>
        </div>
      ) : docs.length === 0 ? (
        <EmptyState
          art="compass"
          title="Nothing designed yet"
          action={
            <>
              <Button icon={LayoutGrid} onClick={() => navigate("design", ["board"])}>
                Draw my game
              </Button>
              <Button icon={Mic} onClick={interview}>
                Interview me
              </Button>
            </>
          }
        >
          Bring what you have, draw it on the board, or talk it through.
        </EmptyState>
      ) : (
        <EmptyState
          art="compass"
          title="Your game, start to end"
          action={
            <Button variant="iris" icon={Sparkles} onClick={() => void runJob(pageJob(false))}>
              Write my game's page
            </Button>
          }
        >
          An agent reads your docs and the game, then writes one page: what the whole game has, in
          the order a player lives it, what is built, and what to play and look for.
          <Problems problems={journey.problems} />
        </EmptyState>
      )}
      <BringBar placeholder="Tell the agent about your game, or drop a doc, a sketch or a link…" />
      <Lightbox />
    </div>
  );
}

/** The game's key art, its name and one line, and the five numbers. */
function Top({ journey }: { journey: Journey }) {
  const head = journey.head;
  if (!head) return null;
  return (
    <header
      {...dragRef(`file:${pageFile("game")}`, head.name)}
      className="relative isolate flex min-h-[280px] items-end overflow-hidden rounded-[var(--radius-sheet)] border border-line-2"
    >
      <Art
        picture={head.art ? { path: head.art } : undefined}
        className="absolute inset-0 -z-20 size-full object-[50%_30%]"
      />
      <span
        aria-hidden
        className="absolute inset-0 -z-10 bg-linear-to-r from-chrome/95 via-chrome/75 to-chrome/15"
      />
      <span
        aria-hidden
        className="absolute inset-0 -z-10 bg-linear-to-t from-chrome/90 to-transparent to-55%"
      />
      <div className="grid w-full gap-2.5 p-7 @max-[560px]:p-4">
        <span className="text-xs font-bold tracking-[0.16em] text-accent-2 uppercase">
          Your game, start to end
        </span>
        <h2 className="font-display text-[44px] leading-none font-bold text-fg @max-[560px]:text-[30px]">
          {head.name}
        </h2>
        {head.line ? <p className="max-w-[56ch] text-doc text-muted">{head.line}</p> : null}
        <div className="mt-2 grid max-w-[860px] grid-cols-[repeat(auto-fit,minmax(128px,1fr))] gap-2.5 @max-[560px]:grid-cols-2">
          {topNumbers(journey).map((n, i) => (
            <div
              key={n.label}
              // The agent's numbers come first, each one of `game.json`'s stats.
              {...(i < Math.min(3, head.stats.length)
                ? dragRef(spotRef(pageFile("game"), `/stats/${i}`), `${n.value} ${n.label}`)
                : {})}
              className="grid gap-px rounded-[var(--radius-sheet)] border border-line-2 bg-bg/70 px-3.5 py-3 backdrop-blur-md"
            >
              <b
                className={cn(
                  "font-display text-[24px] leading-tight font-bold",
                  n.tone === "accent"
                    ? "text-accent-2"
                    : n.tone === "warn"
                      ? "text-warn"
                      : "text-fg",
                )}
              >
                {n.value}
              </b>
              <span className="text-xs text-muted">{n.label}</span>
            </div>
          ))}
        </div>
      </div>
    </header>
  );
}

/** How many checks wait at a stop: a yellow number, or a tick once all are judged. */
function Waiting({ stop }: { stop: JourneyStop }) {
  const left = waiting(stop);
  if (stop.checks.length === 0) return null;
  return left > 0 ? (
    <i className="grid h-[17px] min-w-[17px] place-items-center rounded-full bg-warn px-1 text-2xs font-bold text-chrome not-italic">
      {left}
    </i>
  ) : (
    <i className="grid h-[17px] min-w-[17px] place-items-center rounded-full bg-selected-2 px-1 text-2xs font-bold text-accent-2 not-italic">
      ✓
    </i>
  );
}

/**
 * The journey line, kept at the top while scrolling: the stops in the order a player lives them,
 * green as far as the game is built. A click jumps to the stop.
 */
function Line({
  journey,
  active,
  onGo,
}: {
  journey: Journey;
  active: string | null;
  onGo: (id: string) => void;
}) {
  const row = useRef<HTMLElement>(null);
  // Keep the stop being read in view on a narrow line.
  useEffect(() => {
    const el = row.current;
    const on = active ? el?.querySelector<HTMLElement>(`[data-stop="${active}"]`) : null;
    if (el && on && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2;
    }
  }, [active]);
  return (
    <nav
      ref={row}
      aria-label="The journey"
      className="sticky top-0 z-20 -mx-7 -my-5 flex overflow-x-auto border-b border-line bg-bg/85 px-7 py-2.5 backdrop-blur-lg [scrollbar-width:none] @max-[560px]:-mx-3.5 @max-[560px]:px-3.5"
    >
      {journey.stops.map((s, i) => {
        const built = stopState(s) !== "designed";
        const next = journey.stops[i + 1];
        return (
          <Fragment key={s.id}>
            <button
              type="button"
              data-stop={s.id}
              {...dragRef(`file:${pageFile(s.id)}`, s.title)}
              onClick={() => onGo(s.id)}
              className={cn(
                "group flex shrink-0 grow items-center gap-2 rounded-full py-1 pr-4 pl-1 text-left text-muted hover:bg-surface-2 hover:text-fg",
                active === s.id &&
                  (built
                    ? "bg-selected text-fg ring-1 ring-accent ring-inset"
                    : "bg-surface-2 text-fg ring-1 ring-line-2 ring-inset"),
              )}
            >
              <Art
                picture={s.picture}
                className={cn(
                  "size-[38px] shrink-0 rounded-full ring-2",
                  built ? "ring-accent" : "opacity-70 ring-line-2 grayscale",
                )}
              />
              <span className="grid leading-tight whitespace-nowrap">
                {s.when ? (
                  <small className="text-2xs font-bold tracking-wider text-faint uppercase @max-[560px]:hidden">
                    {s.when}
                  </small>
                ) : null}
                <b className="text-base font-semibold">{s.title}</b>
              </span>
              <Waiting stop={s} />
            </button>
            {next ? (
              <span
                aria-hidden
                className={cn(
                  "w-[18px] shrink-0 self-center border-t-2",
                  stopState(next) === "designed"
                    ? "border-dashed border-line-2"
                    : "border-accent/70",
                )}
              />
            ) : null}
          </Fragment>
        );
      })}
    </nav>
  );
}

/** How far through a list of checks, as a small ring. */
function Ring({ done, total }: { done: number; total: number }) {
  const around = 2 * Math.PI * 14;
  return (
    <svg viewBox="0 0 34 34" className="size-[34px] -rotate-90" aria-hidden>
      <circle cx="17" cy="17" r="14" fill="none" strokeWidth="4" className="stroke-surface-3" />
      <circle
        cx="17"
        cy="17"
        r="14"
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={around}
        strokeDashoffset={around * (1 - (total ? done / total : 0))}
        className="stroke-accent transition-[stroke-dashoffset] duration-500"
      />
    </svg>
  );
}

/** Got ten minutes?: the checks the agent picked to play first, as a row; a switch shows them all. */
function Ten({ journey }: { journey: Journey }) {
  const [list, setList] = useState<"ten" | "all">("ten");
  const picked = tenChecks(journey);
  const all = allChecks(journey);
  if (all.length === 0) return null;
  const ten = list === "ten" && picked.length > 0;
  const shown = ten ? picked : all;
  const p = progress(shown);
  return (
    <section className="grid gap-3.5">
      <div className="flex flex-wrap items-end gap-x-3.5 gap-y-2">
        <h3 className="font-display text-[22px] leading-tight font-bold text-fg">
          {ten ? "Got ten minutes?" : "Everything worth a look"}
        </h3>
        <p className="min-w-[220px] flex-1 pb-0.5 text-base text-muted">
          {ten
            ? "The agent picked these as the most worth playing now."
            : "Every check, from the first second of the game on."}
        </p>
        <span className="flex items-center gap-2.5 text-sm text-muted">
          <Ring done={p.done} total={p.total} />
          {p.done} of {p.total}
          {p.minutes ? ` · ${p.minutes} min` : ""}
        </span>
        {picked.length > 0 ? (
          <Segmented<"ten" | "all">
            size="sm"
            label="Which checks"
            value={list}
            onChange={setList}
            options={[
              { value: "ten", label: "10 minutes" },
              { value: "all", label: "Everything" },
            ]}
          />
        ) : null}
      </div>
      <div className="scroll-thin flex snap-x gap-3 overflow-x-auto pb-2.5">
        {shown.map((placed) => (
          <div key={placed.check.key} className="grid w-[min(384px,84%)] shrink-0 snap-start">
            <CheckCard placed={placed} named />
          </div>
        ))}
      </div>
    </section>
  );
}

/** The line where the built game stops. */
function Band() {
  const [rise, risen] = useRise<HTMLDivElement>();
  return (
    <div
      ref={rise}
      className={cn(
        "grid justify-items-center gap-1 rounded-[var(--radius-sheet)] border border-dashed border-accent bg-linear-to-b from-selected to-transparent px-4 py-5 text-center",
        risen,
      )}
    >
      <b className="font-display text-[20px] leading-tight font-bold text-accent-2">
        Your game stops here today
      </b>
      <span className="max-w-[60ch] text-base text-muted">
        Past this point the game is designed, with its numbers, and mostly not built yet.
      </span>
    </div>
  );
}

/** What the agent wrote that couldn't be drawn, kept quiet. */
function Problems({ problems }: { problems: string[] }) {
  if (problems.length === 0) return null;
  return (
    <details className="text-left text-xs text-faint">
      <summary className="cursor-pointer">
        {problems.length} thing{problems.length === 1 ? "" : "s"} the agent wrote couldn't be drawn
      </summary>
      <ul className="mt-1.5 grid gap-0.5 font-mono">
        {problems.map((p) => (
          // Each starts with the page file it is in (`hook.json: …`).
          <li key={p} {...dragRef(`file:${PAGE_DIR}/${p.split(":")[0]}`)}>
            {p}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Under the last chapter: playable moments the page doesn't name yet, and what didn't parse. */
function Foot({ journey }: { journey: Journey }) {
  const n = journey.loose.length;
  if (n === 0 && journey.problems.length === 0) return null;
  return (
    <div className="grid gap-2">
      {n > 0 ? (
        <p className="flex flex-wrap items-center gap-2.5 text-sm text-muted">
          {n} playable moment{n === 1 ? " isn't" : "s aren't"} on this page yet.
          <Button size="sm" variant="ghost" onClick={() => void runJob(pageJob(true))}>
            Update the page
          </Button>
        </p>
      ) : null}
      <Problems problems={journey.problems} />
    </div>
  );
}

const DOT = {
  built: "bg-accent",
  part: "bg-accent",
  designed: "bg-surface-3 ring-1 ring-line-2 ring-inset",
};

/** The stops beside the page (hidden when the area is narrow), with the checks left at each. */
function Outline({
  journey,
  active,
  onGo,
}: {
  journey: Journey;
  active: string | null;
  onGo: (id: string) => void;
}) {
  const docs = useDocs();
  const navigate = useApp((s) => s.navigate);
  const links = ["decisions", "questions"].flatMap((id) => docs?.find((d) => d.id === id) ?? []);
  const row =
    "flex h-7 items-center gap-2 rounded-[var(--radius-control)] px-2 text-left text-base text-muted hover:bg-surface-2 hover:text-fg";
  return (
    <aside className="flex w-[236px] shrink-0 flex-col gap-3.5 overflow-auto border-r border-line px-2.5 pt-4 pb-4 @max-[1040px]:hidden">
      <div
        {...dragRef(`file:${pageFile("game")}`, journey.head?.name)}
        className="flex items-center gap-2.5 px-1.5"
      >
        <Art
          picture={journey.head?.art ? { path: journey.head.art } : undefined}
          className="size-10 shrink-0 rounded-[var(--radius-card)] border border-line-2 object-[50%_12%]"
        />
        <span className="grid min-w-0">
          <b className="truncate text-md font-semibold text-fg">{journey.head?.name}</b>
          <span className="text-xs text-faint">
            {journey.counts.built} of {journey.counts.things} built
          </span>
        </span>
      </div>
      <nav aria-label="Stops" className="grid gap-px">
        {journey.stops.map((s, i) => {
          const left = waiting(s);
          return (
            <Fragment key={s.id}>
              {journey.band === i ? <span className="mx-2 my-1.5 h-px bg-line" /> : null}
              <button
                type="button"
                {...dragRef(`file:${pageFile(s.id)}`, s.title)}
                onClick={() => onGo(s.id)}
                className={cn(row, active === s.id && "bg-selected text-fg")}
              >
                <i
                  aria-hidden
                  className={cn("size-[7px] shrink-0 rounded-full", DOT[stopState(s)])}
                />
                <span className="min-w-0 flex-1 truncate">{s.title}</span>
                {left > 0 ? (
                  <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-warn px-1 text-2xs font-bold text-chrome">
                    {left}
                  </span>
                ) : null}
              </button>
            </Fragment>
          );
        })}
        {links.length > 0 ? <span className="mx-2 my-1.5 h-px bg-line" /> : null}
        {links.map((d) => (
          <button
            key={d.id}
            type="button"
            {...dragRef(`doc:${d.id}`, d.title)}
            onClick={() => navigate("design", ["doc", d.id])}
            className={row}
          >
            <span className="min-w-0 flex-1 truncate">{d.title}</span>
          </button>
        ))}
      </nav>
      <div className="mt-auto grid gap-1.5 border-t border-line px-2 pt-2.5 text-xs text-faint">
        <span className="flex items-center gap-2">
          <i aria-hidden className={cn("size-[7px] rounded-full", DOT.built)} />
          Built, you can play it
        </span>
        <span className="flex items-center gap-2">
          <i aria-hidden className={cn("size-[7px] rounded-full", DOT.designed)} />
          Designed, not built
        </span>
        <span className="flex items-center gap-2">
          <i aria-hidden className="size-[7px] rounded-full bg-warn" />
          Yellow number: checks left
        </span>
      </div>
    </aside>
  );
}
