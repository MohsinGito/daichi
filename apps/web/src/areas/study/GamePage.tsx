import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { dragRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import type { AreaPage } from "@/generated/AreaPage";
import type { GameCard } from "@/generated/GameCard";
import type { GamePage as Page } from "@/generated/GamePage";
import type { IntakeState } from "@/generated/IntakeState";
import type { PickRow } from "@/generated/PickRow";
import type { PlayState } from "@/generated/PlayState";
import { Button, Skeleton, Spinner } from "@/kit";
import { Gamepad2, MessageSquare, Search, Sparkles, Square } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { AskBar } from "../directions/Top";
import { openInDock } from "../game/start/dock";
import { isWorking } from "../game/start/model";
import { gameRef, tellStudy } from "./ask";
import { BringSection } from "./Bring";
import { partsLine } from "./Home";
import { allPath, countOf, LIGHTS, lightNow, short } from "./model";
import { Cite, NotFound, Pic, SectionTitle, Shot } from "./parts";
import { AreaSection, CastSection } from "./Sections";

/** A section of the page: its anchor and outline line. */
type Part = { id: string; label: string; area?: AreaPage };

/**
 * A game's page (`#/study/game/<game>[/<section>]`): one scroll, an outline beside it. What it is,
 * the whole game at a glance, what it does well and gets wrong, a section per area drawn from the
 * study, its characters, what wasn't found, and Bring to my game. Fills in live while studying.
 */
export function GamePage({
  card,
  intake,
  section,
}: {
  card: GameCard;
  intake: IntakeState;
  section?: string | undefined;
}) {
  const project = useProjectId();
  const client = useQueryClient();
  const key = ["study.page", project, card.id, card.stamp];
  const { data: page } = useQuery({
    queryKey: key,
    queryFn: () => rpc("study.page", { project: project ?? "", game: card.id }),
    enabled: !!project,
    placeholderData: (prev) => prev,
  });
  const studying = intake.study ? isWorking(intake.study) : false;
  const main = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string>("top");

  const parts: Part[] = page ? partsOf(page) : [];
  // Opened on a section (a link, the outline): scroll to it once the page is here.
  const loaded = !!page;
  useEffect(() => {
    if (loaded && section) {
      document.getElementById(`s-${section}`)?.scrollIntoView({ block: "start" });
    }
  }, [loaded, section]);

  if (!page) return <Skeleton lines={8} className="p-8" />;

  const go = (id: string) => {
    document.getElementById(`s-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActive(id);
  };
  const onScroll = () => {
    const top = main.current?.getBoundingClientRect().top ?? 0;
    let current = parts[0]?.id ?? "top";
    for (const p of parts) {
      const el = document.getElementById(`s-${p.id}`);
      if (el && el.getBoundingClientRect().top - top < 120) current = p.id;
    }
    setActive(current);
  };
  const setPicks = (picks: PickRow[]) => client.setQueryData(key, { ...page, picks });
  const ask = (message: string) => tellStudy(project, message);
  const all = page.counts.reduce((n, c) => n + c.count, 0);

  return (
    <div className="flex min-h-0 flex-1">
      <Outline
        page={page}
        card={card}
        parts={parts}
        active={active}
        studying={studying}
        all={all}
        onGo={go}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div ref={main} onScroll={onScroll} className="min-h-0 flex-1 overflow-auto">
          <div className="mx-auto grid w-full max-w-[1080px] gap-14 px-8 pt-6 pb-16">
            {studying && card.now ? (
              <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-iris/40 bg-iris/10 px-4 py-2.5">
                <Spinner className="size-4 text-iris" />
                <span className="min-w-0 flex-1 truncate text-sm">
                  <b>{card.now}</b>
                  <span className="text-muted"> · the page fills in as it learns</span>
                </span>
                {intake.study ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={MessageSquare}
                    onClick={() => intake.study && openInDock(project, intake.study.session)}
                  >
                    Watch in the chat
                  </Button>
                ) : null}
              </div>
            ) : null}
            {page.play && (page.play.status === "playing" || page.play.status === "needs-you") ? (
              <PlayBar project={project ?? ""} game={card.id} play={page.play} />
            ) : null}
            <Hero page={page} />
            <Glance page={page} studying={studying} onGo={go} />
            <Verdicts page={page} />
            {parts
              .filter((p) => p.area || p.id === "characters")
              .map((p) =>
                p.area ? (
                  <AreaSection
                    key={p.id}
                    game={card}
                    area={p.area}
                    studying={studying}
                    onAsk={ask}
                  />
                ) : (
                  <CastSection key={p.id} page={page} />
                ),
              )}
            <Gaps page={page} card={card} onAsk={ask} />
            <BringSection page={page} onPicks={setPicks} />
            {page.problems.length ? (
              <details className="text-xs text-faint">
                <summary className="cursor-pointer">
                  {page.problems.length} thing{page.problems.length === 1 ? "" : "s"} the study
                  wrote couldn't be drawn
                </summary>
                <ul className="mt-2 grid gap-1 font-mono">
                  {page.problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        </div>
        <AskBar
          placeholder={`Ask about ${card.name}, or what to look at next…`}
          onSend={(sent) => ask(`${sent.message}\n\n(About ${gameRef(card)}.)`)}
        />
      </div>
    </div>
  );
}

/** The page's sections in order: the nine areas, characters after progression, the rest after. */
function partsOf(page: Page): Part[] {
  const out: Part[] = [
    { id: "top", label: "What it is" },
    { id: "glance", label: "At a glance" },
  ];
  if (page.head.verdicts.length) out.push({ id: "verdicts", label: "Does well, gets wrong" });
  const cast = page.counts.some((c) => c.kind === "character") || page.cast.summary;
  for (const a of page.areas) {
    out.push({ id: a.id, label: a.name, area: a });
    if (a.id === "progression" && cast) out.push({ id: "characters", label: "Characters" });
  }
  if (page.areas.some((a) => a.missing.length)) out.push({ id: "gaps", label: "Not found yet" });
  out.push({ id: "bring", label: "Bring to my game" });
  return out;
}

/** What a section of the page drags into the chat as. */
function partRef(game: string, part: string): string {
  if (part === "top" || part === "glance") return `study:${game}`;
  if (part === "verdicts") return `study:${game}/game/verdicts`;
  return `study:${game}/${part}`;
}

const DOT: Record<string, string> = {
  learned: "bg-accent",
  reading: "bg-iris animate-breathe",
  found: "bg-line-2",
  none: "bg-surface-3",
};

function Outline({
  page,
  card,
  parts,
  active,
  studying,
  all,
  onGo,
}: {
  page: Page;
  card: GameCard;
  parts: Part[];
  active: string;
  studying: boolean;
  all: number;
  onGo: (id: string) => void;
}) {
  const navigate = useApp((s) => s.navigate);
  const nine = page.areas.slice(0, 9);
  const known = nine.filter((a) => a.light === "learned").length;
  const gaps = page.areas.reduce((n, a) => n + a.missing.length, 0);
  const r = 15;
  const arc = 2 * Math.PI * r;
  return (
    <aside className="hidden w-[232px] shrink-0 flex-col gap-4 overflow-auto border-r border-line px-3 py-4 lg:flex">
      <div className="flex items-center gap-2.5 px-1" {...dragRef(`study:${page.id}`, page.name)}>
        <Pic path={card.cover} small className="size-10 shrink-0 rounded-[var(--radius-small)]" />
        <span className="grid min-w-0">
          <b className="truncate text-sm">{page.name}</b>
          <span className="truncate text-2xs text-faint">{partsLine(page)}</span>
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-[var(--radius-card)] bg-surface-2 px-3 py-2.5">
        <svg viewBox="0 0 36 36" className="size-9 shrink-0 -rotate-90" aria-hidden>
          <circle cx="18" cy="18" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="4" />
          <circle
            cx="18"
            cy="18"
            r={r}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${(known / Math.max(nine.length, 1)) * arc} ${arc}`}
          />
        </svg>
        <span className="grid">
          <b className="text-sm">
            {known} of {nine.length} known
          </b>
          <span className="text-2xs text-faint">
            {gaps ? `${gaps} thing${gaps === 1 ? "" : "s"} not found yet` : "nothing missing"}
          </span>
        </span>
      </div>
      {all > 0 ? (
        <Button
          size="sm"
          variant="outline"
          icon={Search}
          className="justify-start"
          onClick={() => navigate("study", allPath(card.id))}
        >
          See all {all.toLocaleString()} things
        </Button>
      ) : null}
      <nav className="grid gap-px">
        {parts.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onGo(p.id)}
            {...dragRef(partRef(page.id, p.id), p.label)}
            className={cn(
              "flex h-7 items-center gap-2 rounded-[var(--radius-control)] px-2 text-left text-xs text-muted hover:bg-surface-2 hover:text-fg",
              active === p.id && "bg-selected text-fg",
            )}
          >
            {p.area ? (
              <i
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  DOT[lightNow(p.area.light, studying, p.area.facts.length > 0)],
                )}
              />
            ) : (
              <i className="size-1.5 shrink-0" />
            )}
            <span className="truncate">{p.label}</span>
          </button>
        ))}
      </nav>
    </aside>
  );
}

/**
 * What it is, in full-width rows so nothing leaves a hole: name and pitch beside who it's for,
 * its pictures, its numbers, what Daichi has from it.
 */
function Hero({ page }: { page: Page }) {
  const navigate = useApp((s) => s.navigate);
  const h = page.head;
  const line = [partsLine(page), ...h.tags].join(" · ");
  return (
    <section id="s-top" className="grid scroll-mt-4 gap-5">
      <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
        <div className="grid min-w-[min(100%,380px)] flex-1 content-start gap-4">
          <span className="text-2xs font-semibold tracking-wider text-faint uppercase">
            What it is
          </span>
          <div className="grid gap-1.5" {...dragRef(`study:${page.id}`, page.name)}>
            <h1 className="font-display text-[28px] leading-9">{page.name}</h1>
            <span className="text-xs text-faint">{line}</span>
          </div>
          {h.pitch ? (
            <p className="max-w-[68ch] text-md leading-relaxed text-muted">{h.pitch}</p>
          ) : (
            <NotFound>No pitch yet: the study writes one as it learns the game.</NotFound>
          )}
        </div>
        {h.madeFor ? (
          <div
            {...dragRef(`study:${page.id}/game/madeFor`, "Made for")}
            className="grid w-[300px] max-w-full gap-1 rounded-[var(--radius-card)] border border-line bg-surface p-3"
          >
            <span className="text-2xs font-semibold text-faint uppercase">Made for</span>
            <p className="text-xs leading-relaxed text-muted">{h.madeFor}</p>
          </div>
        ) : null}
      </div>
      {page.reel.length ? (
        <div className="flex flex-wrap gap-2">
          {page.reel.map((s) => (
            <Shot
              key={s}
              path={s}
              small={false}
              className="h-56 shrink-0 rounded-[var(--radius-small)] border border-line [&_img]:h-full [&_img]:w-auto"
            />
          ))}
        </div>
      ) : null}
      {h.stats.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">
          {h.stats.map((s, i) => (
            <div
              key={s.label}
              {...dragRef(`study:${page.id}/game/stats/${i}`, s.label)}
              className="grid content-start gap-0.5 rounded-[var(--radius-card)] border border-line bg-surface p-3"
            >
              <b className="truncate text-lg">{s.value}</b>
              <span className="text-2xs text-muted">
                {s.label}
                {s.note ? ` · ${s.note}` : ""}
                <Cite cite={s.cite} at={s.at} />
              </span>
            </div>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1.5 text-2xs font-semibold text-faint uppercase">
          What Daichi has from it
        </span>
        {page.counts.map((c) => (
          <button
            key={c.kind}
            type="button"
            onClick={() => navigate("study", allPath(page.id, c.kind))}
            className="inline-flex h-6 items-center gap-1.5 rounded-full border border-line px-2.5 text-2xs text-muted hover:border-line-2 hover:text-fg"
          >
            <i className="size-1.5 rounded-full bg-ok" />
            {countOf(c.count, c.kind)}
          </button>
        ))}
      </div>
    </section>
  );
}

/** The nine areas as tiles: what each is, in a line. */
function Glance({
  page,
  studying,
  onGo,
}: {
  page: Page;
  studying: boolean;
  onGo: (id: string) => void;
}) {
  return (
    <section id="s-glance" className="grid scroll-mt-4 gap-4">
      <SectionTitle
        title="The whole game at a glance"
        note="Nine parts of the game. Click one to jump to it."
        drag={`study:${page.id}`}
      />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
        {page.areas.slice(0, 9).map((a) => {
          const light = lightNow(a.light, studying, a.facts.length > 0);
          const pic = a.blocks.flatMap(blockShot)[0];
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onGo(a.id)}
              {...dragRef(`study:${page.id}/${a.id}`, a.name)}
              className={cn(
                "grid content-start gap-1.5 rounded-[var(--radius-card)] border border-line bg-surface p-3 text-left hover:border-line-2",
                light === "reading" && "border-iris/40",
              )}
            >
              <span className="flex items-center gap-2">
                <i className={cn("size-2 rounded-full", DOT[light])} />
                <b className="flex-1 truncate text-sm">{a.name}</b>
                <span className="text-2xs text-faint">{LIGHTS[light].word}</span>
              </span>
              {pic ? (
                <Pic path={pic} small className="h-20 w-full rounded-[var(--radius-small)]" />
              ) : null}
              <span className="line-clamp-3 text-xs text-muted">
                {a.summary ?? a.facts[0]?.text ?? <NotFound />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** A picture a block shows, for the area's tile. */
function blockShot(b: AreaPage["blocks"][number]): string[] {
  switch (b.type) {
    case "annotated":
      return [b.shot];
    case "graph":
      return b.nodes.flatMap((n) => (n.shot ? [n.shot] : []));
    case "timeline":
      return b.items.flatMap((n) => (n.shot ? [n.shot] : []));
    case "shots":
      return b.items.map((i) => i.file);
    default:
      return [];
  }
}

/** What it does well and gets wrong, each with how it's known. */
function Verdicts({ page }: { page: Page }) {
  const v = page.head.verdicts;
  if (!v.length) return null;
  return (
    <section id="s-verdicts" className="grid scroll-mt-4 gap-4">
      <SectionTitle
        title="What it does well, and gets wrong"
        note="Each says how it's known: seen while playing, measured, or what players say."
        drag={`study:${page.id}/game/verdicts`}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {(["good", "bad"] as const).map((kind) => (
          <div key={kind} className="grid content-start gap-2">
            <h3 className={cn("text-sm font-semibold", kind === "good" ? "text-ok" : "text-bad")}>
              {kind === "good" ? "Does well" : "Gets wrong"}
            </h3>
            {v
              .filter((x) => x.kind === kind)
              .map((x) => (
                <div
                  key={x.text}
                  {...dragRef(`study:${page.id}/game/verdicts/${v.indexOf(x)}`, short(x.text))}
                  className="flex gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-2.5"
                >
                  {x.shot ? (
                    <Shot
                      path={x.shot}
                      className="h-16 w-28 shrink-0 rounded-[var(--radius-small)]"
                    />
                  ) : null}
                  <span className="grid content-start gap-1 text-sm">
                    <span>{x.text}</span>
                    <span className="flex flex-wrap items-center text-2xs text-faint">
                      {x.how ? <span className="mr-1">{x.how}</span> : null}
                      <Cite cite={x.cite} at={x.at} className="ml-0" />
                    </span>
                  </span>
                </div>
              ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Everything looked for and not found, with a button to look again. */
function Gaps({
  page,
  card,
  onAsk,
}: {
  page: Page;
  card: GameCard;
  onAsk: (message: string) => void;
}) {
  const gaps = page.areas.flatMap((a) => a.missing.map((m, n) => ({ area: a, text: m, n })));
  if (!gaps.length) return null;
  return (
    <section id="s-gaps" className="grid scroll-mt-4 gap-4">
      <SectionTitle
        title="Not found yet"
        note="What the study looked for and couldn't find."
        drag={`study:${page.id}/gaps`}
      />
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
        {gaps.map((g) => (
          <div
            key={`${g.area.id}-${g.text}`}
            {...dragRef(`study:${page.id}/${g.area.id}/missing/${g.n}`, short(g.text))}
            className="flex items-center gap-3 border-b border-line px-4 py-2 text-sm last:border-b-0"
          >
            <span className="w-36 shrink-0 truncate text-xs text-faint">{g.area.name}</span>
            <span className="min-w-0 flex-1">{g.text}</span>
            <Button
              size="sm"
              variant="ghost"
              icon={Sparkles}
              onClick={() => onAsk(`Find this about ${gameRef(card)} (${g.area.name}): ${g.text}`)}
            >
              Find it
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The game being played and filmed (`daichi ref play`): how far it is, and Stop. */
function PlayBar({ project, game, play }: { project: string; game: string; play: PlayState }) {
  const [stopping, setStopping] = useState(false);
  const stuck = play.status === "needs-you";
  const who =
    play.way !== "agent"
      ? "A model is playing"
      : play.playerSession
        ? "The player agent is playing a round"
        : "The study agent is playing";
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-[var(--radius-card)] border px-4 py-2.5",
        stuck ? "border-warn/40 bg-warn/10" : "border-iris/40 bg-iris/10",
      )}
    >
      {stuck ? <Gamepad2 className="size-4 text-warn" /> : <Spinner className="size-4 text-iris" />}
      <span className="min-w-0 flex-1 truncate text-sm">
        <b>{stuck ? "The player is stuck; the study agent is helping" : who}</b>
        <span className="text-muted">
          {" "}
          · {play.pieces} {play.pieces === 1 ? "clip" : "clips"} filmed so far
          {stuck && play.why ? ` · ${play.why}` : ""}
        </span>
      </span>
      <Button
        size="sm"
        variant="ghost"
        icon={Square}
        disabled={stopping}
        onClick={() => {
          setStopping(true);
          void rpc("play.stop", { project, game }).finally(() => setStopping(false));
        }}
      >
        {stopping ? "Stopping…" : "Stop"}
      </Button>
    </div>
  );
}
