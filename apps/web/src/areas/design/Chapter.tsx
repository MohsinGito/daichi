import { type ReactNode, useCallback, useState } from "react";
import { dragRef, spotRef } from "@/data/attach";
import { useDocs } from "@/data/project";
import { askMosim } from "@/dock/ask";
import type { JourneyStop } from "@/generated/JourneyStop";
import type { JourneyThing } from "@/generated/JourneyThing";
import type { Stat } from "@/generated/Stat";
import { Badge, Button } from "@/kit";
import { Play, Sparkles } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { BlockView } from "../study/blocks";
import { Art, CheckCard, playScenario } from "./Checks";
import { pageFile, shapeJob, stateWord, stopState } from "./model";

/** How many checks a chapter shows before Show more. */
const SHOWN = 3;

function openDoc(id: string) {
  useApp.getState().navigate("design", ["doc", ...id.split("/")]);
}

/** Fades a part of the page in the first time it scrolls into view; it is visible without it. */
export function useRise<T extends HTMLElement>() {
  const [seen, setSeen] = useState(false);
  const ref = useCallback((el: T | null) => {
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.08 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, seen ? "animate-slide-up [animation-duration:600ms]" : ""] as const;
}

/** A small heading inside a chapter, with a line running to the edge. */
function Head({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5 text-xs font-bold tracking-widest text-faint uppercase after:h-px after:flex-1 after:bg-line">
      {children}
    </span>
  );
}

/**
 * One stop of the journey: a banner (art, number, when, title, how much is built, Play from here),
 * then the story (words, drawings, what happens in order, what's in it) with its numbers and its
 * checks beside it. A stop with nothing built reads as designed, with Shape this part.
 */
export function Chapter({ stop, n }: { stop: JourneyStop; n: number }) {
  const [more, setMore] = useState(false);
  const [rise, risen] = useRise<HTMLElement>();
  const state = stopState(stop);
  const designed = state === "designed";
  const shape = () => askMosim(shapeJob(stop));
  const checks = more ? stop.checks : stop.checks.slice(0, SHOWN);
  const file = pageFile(stop.id);

  return (
    <section ref={rise} id={`stop-${stop.id}`} className={cn("grid scroll-mt-[72px] gap-5", risen)}>
      <div
        {...dragRef(`file:${file}`, stop.title)}
        className={cn(
          "relative isolate flex min-h-[170px] items-end overflow-hidden rounded-[var(--radius-sheet)] border border-line-2",
          designed && "border-dashed",
        )}
      >
        <Art
          picture={stop.picture}
          className={cn(
            "absolute inset-0 -z-20 size-full",
            designed && "opacity-60 grayscale-[0.85]",
          )}
        />
        <span
          aria-hidden
          className="absolute inset-0 -z-10 bg-linear-to-r from-chrome/95 via-chrome/65 to-chrome/15"
        />
        <div className="flex w-full flex-wrap items-end gap-x-5 gap-y-3 p-5">
          <span
            aria-hidden
            className="font-display text-[64px] leading-[0.8] font-bold text-transparent [-webkit-text-stroke:1.5px_var(--faint)]"
          >
            {String(n).padStart(2, "0")}
          </span>
          <div className="grid min-w-[220px] flex-1 gap-1">
            {stop.when ? (
              <span
                className={cn(
                  "text-xs font-bold tracking-widest uppercase",
                  designed ? "text-muted" : "text-accent-2",
                )}
              >
                {stop.when}
              </span>
            ) : null}
            <h3 className="font-display text-[26px] leading-tight font-bold text-fg">
              {stop.title}
            </h3>
            {stop.line ? <p className="max-w-[52ch] text-md text-muted">{stop.line}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stop.things.length > 0 ? (
              <Badge tone={state === "built" ? "accent" : state === "part" ? "iris" : "neutral"}>
                {stateWord(stop)}
              </Badge>
            ) : null}
            {designed ? (
              <Button size="sm" variant="iris" icon={Sparkles} onClick={shape}>
                Shape this part
              </Button>
            ) : stop.play?.found ? (
              <Button
                size="sm"
                variant="outline"
                icon={Play}
                className="bg-bg/70 backdrop-blur-sm"
                onClick={() => stop.play && playScenario(stop.play)}
              >
                Play from here
              </Button>
            ) : null}
          </div>
        </div>
        {stop.built > 0 ? (
          <i
            aria-hidden
            className="absolute bottom-0 left-0 h-1 bg-accent"
            style={{ width: `${(stop.built / stop.things.length) * 100}%` }}
          />
        ) : null}
      </div>

      <div className="grid items-start gap-6 @min-[860px]:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)]">
        <div className="grid min-w-0 gap-4">
          {stop.lead ? <p className="text-doc text-fg">{stop.lead}</p> : null}
          {stop.blocks.map((b, i) => (
            <BlockView key={`${b.type}-${i.toString()}`} block={b} />
          ))}
          {stop.beats.length > 0 ? (
            <>
              <Head>What happens, in order</Head>
              <div className="scroll-thin flex gap-2.5 overflow-x-auto pb-2">
                {stop.beats.map((b, i) => {
                  const play = b.play?.found ? b.play : undefined;
                  const body = (
                    <>
                      <span className="relative block">
                        <Art
                          picture={b.picture}
                          className="aspect-[9/14] w-full rounded-[var(--radius-sheet)] border border-line-2 object-top"
                        />
                        <i className="absolute top-1.5 left-1.5 grid size-5 place-items-center rounded-full bg-scrim text-2xs font-bold text-fg not-italic">
                          {i + 1}
                        </i>
                      </span>
                      <b className="text-sm leading-tight font-semibold text-fg">{b.label}</b>
                      {b.note ? (
                        <span className="text-xs leading-snug text-muted">{b.note}</span>
                      ) : null}
                    </>
                  );
                  const box = "flex w-[124px] shrink-0 flex-col gap-1.5 text-left";
                  const drag = dragRef(spotRef(file, `/beats/${i}`), b.label);
                  return play ? (
                    <button
                      key={`${b.label}-${i.toString()}`}
                      type="button"
                      {...drag}
                      title="Play it"
                      onClick={() => playScenario(play)}
                      className={cn(box, "[&_img]:hover:border-accent")}
                    >
                      {body}
                    </button>
                  ) : (
                    <div key={`${b.label}-${i.toString()}`} {...drag} className={box}>
                      {body}
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
          {stop.things.length > 0 ? (
            <>
              <Head>{designed ? "What's planned here" : "What's in it"}</Head>
              <div className="flex flex-wrap gap-1.5">
                {stop.things.map((t, i) => (
                  <ThingPill
                    key={`${t.label}-${i.toString()}`}
                    thing={t}
                    spot={spotRef(file, `/things/${i}`)}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>

        <aside className="grid min-w-0 gap-3.5 @max-[860px]:order-first">
          {stop.numbers.length > 0 ? (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
              {stop.numbers.map((s, i) => (
                <BigNumber
                  key={`${s.value}-${s.label}`}
                  stat={s}
                  quiet={designed}
                  spot={spotRef(file, `/numbers/${i}`)}
                />
              ))}
            </div>
          ) : null}
          <Head>{stop.checks.length > 0 ? "Look at this" : "Nothing to test yet"}</Head>
          {stop.checks.length > 0 ? (
            <div className="grid gap-2.5">
              {checks.map((check) => (
                <CheckCard key={check.key} placed={{ check, stop }} />
              ))}
              {stop.checks.length > SHOWN ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="justify-self-start"
                  onClick={() => setMore((m) => !m)}
                >
                  {more ? "Show fewer" : `Show ${stop.checks.length - SHOWN} more`}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="grid justify-items-start gap-2.5 rounded-[var(--radius-sheet)] border border-dashed border-line-2 p-4 text-base text-muted">
              {designed
                ? "This part isn't built, so there is nothing to play yet. You can still shape it now, while changing it costs nothing."
                : "No checks here yet. Ask the agent for some when this part changes."}
              {designed ? (
                <Button size="sm" variant="outline" icon={Sparkles} onClick={shape}>
                  Shape this part
                </Button>
              ) : null}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

const DOT: Record<JourneyThing["state"], string> = {
  built: "bg-accent",
  building: "bg-iris",
  designed: "bg-surface-3 ring-1 ring-line-2 ring-inset",
};

/** One thing of a chapter with its state: its name opens its doc, a built one plays. */
function ThingPill({ thing, spot }: { thing: JourneyThing; spot: string }) {
  const play = thing.play?.found ? thing.play : undefined;
  const doc = thing.doc?.title ? thing.doc : undefined;
  const name = (
    <>
      <i aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[thing.state])} />
      {thing.label}
    </>
  );
  return (
    <span
      {...dragRef(spot, thing.label)}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border border-line-2 pr-3 pl-3 text-base",
        thing.state === "designed" ? "border-dashed text-muted" : "bg-surface text-fg",
        play && "pr-1",
      )}
    >
      {doc ? (
        <button
          type="button"
          title={`Open ${doc.title}`}
          onClick={() => openDoc(doc.id)}
          className="inline-flex items-center gap-1.5 hover:underline"
        >
          {name}
        </button>
      ) : (
        <span className="inline-flex items-center gap-1.5">{name}</span>
      )}
      {thing.new ? <Badge tone="iris">new</Badge> : null}
      {thing.state === "building" ? (
        <small className="text-xs text-faint">being built</small>
      ) : null}
      {play ? (
        <button
          type="button"
          title="Play it"
          aria-label={`Play ${thing.label}`}
          onClick={() => playScenario(play)}
          className="grid size-[22px] place-items-center rounded-full bg-surface-3 text-fg hover:bg-accent hover:text-accent-fg"
        >
          <Play aria-hidden className="size-2.5 fill-current" />
        </button>
      ) : null}
    </span>
  );
}

/** One of a chapter's big numbers, with what it counts and where it comes from. */
function BigNumber({ stat, quiet, spot }: { stat: Stat; quiet: boolean; spot: string }) {
  const docs = useDocs();
  const id = stat.cite.replace(/^docs\//, "").replace(/\.md$/, "");
  const doc = stat.cite.startsWith("docs/") ? docs?.find((d) => d.id === id) : undefined;
  return (
    <div
      {...dragRef(spot, `${stat.value} ${stat.label}`)}
      className={cn(
        "grid gap-px border-l-[3px] py-1 pl-3",
        quiet ? "border-line-2" : "border-accent",
      )}
    >
      <b className="font-display text-[24px] leading-tight font-bold text-fg">{stat.value}</b>
      <span className="text-sm leading-snug text-muted">
        {stat.label}
        {stat.note ? <span className="text-faint"> · {stat.note}</span> : null}
      </span>
      {doc ? (
        <button
          type="button"
          {...dragRef(`doc:${doc.id}`, doc.title)}
          onClick={() => openDoc(doc.id)}
          className="justify-self-start text-left text-xs text-faint underline hover:text-fg"
        >
          {doc.title}
        </button>
      ) : null}
    </div>
  );
}
