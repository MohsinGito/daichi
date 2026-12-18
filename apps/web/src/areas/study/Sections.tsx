import { dragRef } from "@/data/attach";
import type { AreaPage } from "@/generated/AreaPage";
import type { GameCard } from "@/generated/GameCard";
import type { GamePage } from "@/generated/GamePage";
import { Badge, Button } from "@/kit";
import { Sparkles } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { gameRef } from "./ask";
import { BlockView } from "./blocks";
import { allPath, countOf, LIGHTS, lightNow, short } from "./model";
import { Cite, NotFound, Pic, SectionTitle } from "./parts";

/**
 * One area of the game: what the study learned (its summary), drawn (its blocks), each fact with
 * where it came from, and what it didn't find. An area nobody read yet is one quiet line.
 */
export function AreaSection({
  game,
  area: a,
  studying,
  onAsk,
}: {
  game: GameCard;
  area: AreaPage;
  studying: boolean;
  onAsk: (message: string) => void;
}) {
  const light = lightNow(a.light, studying, a.facts.length > 0);
  const ref = `study:${game.id}/${a.id}`;
  const empty = !a.summary && a.facts.length === 0 && a.blocks.length === 0;
  const ask = (
    <Button
      size="sm"
      variant="ghost"
      icon={Sparkles}
      onClick={() =>
        onAsk(
          empty
            ? `Study the ${a.name.toLowerCase()} of ${gameRef(game)}.`
            : `Dig deeper into the ${a.name.toLowerCase()} of ${gameRef(game)}: what's still missing, and draw it.`,
        )
      }
    >
      {empty ? "Study this" : "Dig deeper"}
    </Button>
  );
  if (empty) {
    return (
      <section
        id={`s-${a.id}`}
        {...dragRef(ref, a.name)}
        className={cn(
          "flex scroll-mt-4 items-center gap-3 rounded-[var(--radius-card)] border border-dashed border-line px-4 py-3",
          light === "reading" && "animate-breathe border-iris/50",
        )}
      >
        <b className="text-sm">{a.name}</b>
        <span className="flex-1 text-xs text-faint">
          {light === "reading"
            ? "Reading it now…"
            : light === "found"
              ? "Tools found material for it; nobody read it yet."
              : "Not found yet."}
        </span>
        {light === "reading" ? null : ask}
      </section>
    );
  }
  return (
    <section id={`s-${a.id}`} className="grid scroll-mt-4 gap-4">
      <SectionTitle title={a.name} note={LIGHTS[light].word} drag={ref}>
        {ask}
      </SectionTitle>
      {light === "reading" ? (
        <div className="h-1 overflow-hidden rounded-full bg-surface-3">
          <div className="h-full w-1/3 animate-breathe rounded-full bg-iris" />
        </div>
      ) : null}
      {a.summary ? <p className="max-w-[72ch] text-md leading-relaxed">{a.summary}</p> : null}
      {a.blocks.length ? (
        <div className="grid gap-5">
          {a.blocks.map((b, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: blocks are in the study's order
            <BlockView key={`${b.type}-${i}`} block={b} drag={`${ref}/blocks/${i}`} />
          ))}
        </div>
      ) : null}
      {a.facts.length ? (
        <ul className="grid gap-1.5 text-sm">
          {a.facts.map((f, i) => (
            <li
              key={f.text}
              className="flex gap-2"
              {...dragRef(`${ref}/facts/${i}`, short(f.text))}
            >
              <span className="mt-2 size-1 shrink-0 rounded-full bg-faint" />
              <span className="text-muted">
                {f.text}
                <Cite cite={f.cite} at={f.at} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {a.missing.length ? (
        <p className="text-xs" {...dragRef(`${ref}/missing`, `${a.name}: not found yet`)}>
          <span className="text-faint">Not found yet: </span>
          <NotFound>{a.missing.join(" · ")}</NotFound>
        </p>
      ) : null}
    </section>
  );
}

/** The characters: what the study says about them, its drawings, and the first few. */
export function CastSection({ page }: { page: GamePage }) {
  const navigate = useApp((s) => s.navigate);
  const total = page.counts.find((c) => c.kind === "character")?.count ?? 0;
  const { summary, blocks, first } = page.cast;
  return (
    <section id="s-characters" className="grid scroll-mt-4 gap-4">
      <SectionTitle
        title="Characters"
        note={total ? countOf(total, "character") : undefined}
        drag={`study:${page.id}/characters`}
      >
        {total > first.length ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate("study", allPath(page.id, "character"))}
          >
            See all {total.toLocaleString()}
          </Button>
        ) : null}
      </SectionTitle>
      {summary ? <p className="max-w-[72ch] text-md leading-relaxed">{summary}</p> : null}
      {blocks.length ? (
        <div className="grid gap-5">
          {blocks.map((b, i) => (
            <BlockView
              // biome-ignore lint/suspicious/noArrayIndexKey: blocks are in the study's order
              key={`${b.type}-${i}`}
              block={b}
              drag={`study:${page.id}/characters/blocks/${i}`}
            />
          ))}
        </div>
      ) : null}
      {first.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
          {first.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate("study", allPath(page.id, "character", c.id))}
              {...dragRef(`study:${page.id}/character/${c.title}`, c.title)}
              className="grid content-start overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface text-left hover:border-line-2"
            >
              <Pic path={c.picture} small className="aspect-square w-full" />
              <span className="grid gap-1 p-2.5">
                <b className="truncate text-sm">{c.title}</b>
                {c.sub ? <span className="line-clamp-2 text-2xs text-muted">{c.sub}</span> : null}
                <span className="flex flex-wrap gap-1">
                  {Object.values(c.tags)
                    .slice(0, 3)
                    .map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  {c.rig ? <Badge tone="info">moves</Badge> : null}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <NotFound>No characters listed yet.</NotFound>
      )}
    </section>
  );
}
