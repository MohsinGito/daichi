import { toast } from "sonner";
import { dragRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import type { AreaLight } from "@/generated/AreaLight";
import type { GameCard } from "@/generated/GameCard";
import type { IntakeState } from "@/generated/IntakeState";
import type { StudyState } from "@/generated/StudyState";
import { ContextMenu, confirmDelete, EmptyState, IconButton, Spinner } from "@/kit";
import { Trash2 } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { isWorking } from "../game/start/model";
import { countOf, lightNow, partLabel } from "./model";
import { Pic } from "./parts";

const SEGMENT: Record<AreaLight, string> = {
  learned: "bg-accent",
  reading: "bg-iris animate-breathe",
  found: "bg-line-2",
  none: "bg-surface-3",
};

/** The nine areas of a game as one bar: known, being read, found, not yet. */
export function NineBar({ lights, studying }: { lights: AreaLight[]; studying: boolean }) {
  const known = lights.filter((l) => l === "learned").length;
  return (
    <span className="grid grid-cols-9 gap-[3px]" title={`${known} of ${lights.length} known`}>
      {lights.map((l, i) => (
        <i
          // biome-ignore lint/suspicious/noArrayIndexKey: the nine areas are fixed, in order
          key={i}
          className={cn("h-1.5 rounded-full", SEGMENT[lightNow(l, studying, false)])}
        />
      ))}
    </span>
  );
}

/** What a game is made of, in words: `Store page + App`. */
export function partsLine(card: Pick<GameCard, "parts">): string {
  return card.parts.map(partLabel).join(" + ");
}

/** Your games (`#/study`): one card per studied game, and how a study works. */
export function Home({
  study,
  intake,
  onTools,
}: {
  study: StudyState;
  intake: IntakeState;
  /** Opens the header's list of tools to install. */
  onTools: () => void;
}) {
  const studying = intake.study ? isWorking(intake.study) : false;
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="mx-auto grid w-full max-w-[1180px] gap-6 px-7 py-7">
        <div className="flex items-baseline gap-3">
          <h2 className="text-lg font-semibold">Your games</h2>
          <span className="text-xs text-faint">
            One card per game: its store page, app and videos together
          </span>
        </div>
        {study.games.length === 0 ? (
          <EmptyState art="compass" title={studying ? "Looking for games" : "No games yet"}>
            {studying
              ? "The agent is finding games to study. Each one shows here as it comes in."
              : "Paste a store link, a web game, a video or the app below, or just say what to look for."}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
            {study.games.map((g) => (
              <Card key={g.id} card={g} intake={intake} studying={studying} onTools={onTools} />
            ))}
          </div>
        )}
        <Steps />
      </div>
    </div>
  );
}

function Card({
  card,
  intake,
  studying,
  onTools,
}: {
  card: GameCard;
  intake: IntakeState;
  studying: boolean;
  onTools: () => void;
}) {
  const navigate = useApp((s) => s.navigate);
  const project = useProjectId();
  const live = studying && !!card.now;
  const known = card.lights.filter((l) => l === "learned").length;
  const waiting = intake.sources.some(
    (s) =>
      (s.id === card.id || card.parts.some((p) => p.id === s.id)) &&
      s.steps.some((st) => st.status !== "ok" && st.needs.length > 0),
  );
  const count = (k: GameCard["counts"][number]["kind"]) =>
    card.counts.find((c) => c.kind === k)?.count ?? 0;
  const things = (["screen", "clip", "character"] as const)
    .filter((k) => count(k) > 0)
    .map((k) => countOf(count(k), k));
  const remove = async () => {
    if (!project) return;
    const yes = await confirmDelete({
      title: `Delete ${card.name}?`,
      description: "Everything learned about this game goes away. This can't be undone.",
    });
    if (!yes) return;
    try {
      await rpc("intake.forget", { project, source: card.id });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const shots = card.shots.length ? card.shots : card.cover ? [card.cover] : [];
  return (
    <ContextMenu items={[{ label: "Delete", icon: Trash2, danger: true, onSelect: remove }]}>
      {/* biome-ignore lint/a11y/useSemanticElements: holds the delete button, so it can't be a <button> */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => navigate("study", ["game", card.id])}
        onKeyDown={(e) => e.key === "Enter" && navigate("study", ["game", card.id])}
        {...dragRef(`study:${card.id}`, card.name)}
        className={cn(
          "group relative grid cursor-pointer overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface text-left transition-colors hover:border-line-2",
          live && "border-iris/50",
        )}
      >
        <div className="relative h-[150px] overflow-hidden bg-bg-2">
          {shots.length === 0 ? (
            <Pic path={null} className="size-full" />
          ) : (
            <div className="absolute inset-x-6 top-4 bottom-0 flex justify-center">
              {shots.slice(0, 3).map((s, i) => (
                <Pic
                  key={s}
                  path={s}
                  className={cn(
                    "absolute top-0 h-[160px] w-[45%] rounded-t-[var(--radius-small)] border border-line-2 shadow-float transition-transform",
                    shots.length === 1 && "w-[80%]",
                    i === 0 && shots.length > 1 && "left-[8%] -rotate-6 group-hover:-rotate-8",
                    i === 1 && "z-10",
                    i === 2 && "right-[8%] rotate-6 group-hover:rotate-8",
                  )}
                />
              ))}
            </div>
          )}
          <span className="absolute top-2.5 left-2.5 z-20 rounded-full bg-bg/85 px-2 py-0.5 text-2xs font-medium text-muted">
            {partsLine(card)}
          </span>
          <IconButton
            icon={Trash2}
            label="Delete"
            size="sm"
            className="absolute top-2 right-2 z-20 opacity-0 group-hover:opacity-100"
            onClick={(e) => {
              e.stopPropagation();
              void remove();
            }}
          />
        </div>
        <div className="grid gap-2.5 p-4">
          <b className="truncate text-md">{card.name}</b>
          {card.pitch ? <p className="line-clamp-2 text-xs text-muted">{card.pitch}</p> : null}
          {card.stats.length ? (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              {card.stats.map((s) => (
                <span key={s.label}>
                  <b className="text-fg">{s.value}</b> {s.label}
                </span>
              ))}
            </div>
          ) : null}
          <NineBar lights={card.lights} studying={studying} />
          <div className="flex items-center gap-2 text-2xs text-faint">
            {waiting ? (
              <button
                type="button"
                className="text-left text-warn hover:underline"
                onClick={(e) => {
                  e.stopPropagation();
                  onTools();
                }}
              >
                Waiting for you to install a tool
              </button>
            ) : live ? (
              <span className="flex min-w-0 items-center gap-1.5 text-iris">
                <Spinner className="size-3" />
                <span className="truncate">{card.now}</span>
              </span>
            ) : known === card.lights.length ? (
              <span className="text-ok">Fully studied</span>
            ) : (
              <span>
                {known} of {card.lights.length} known
              </span>
            )}
            {things.length && !live ? (
              <span className="truncate">· {things.join(" · ")}</span>
            ) : null}
          </div>
        </div>
      </div>
    </ContextMenu>
  );
}

const STEPS = [
  ["Bring it", "A link, a file or a video. Daichi gets the app itself when it can."],
  [
    "Watch it come apart",
    "The agent plays it, pulls its art and numbers, and the page fills in live.",
  ],
  [
    "Take what you like",
    "Per part: skip it, keep it as an idea, or copy its numbers into your game.",
  ],
] as const;

/** How a study works, in three steps. */
function Steps() {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {STEPS.map(([title, text], i) => (
        <div
          key={title}
          className="flex gap-3 rounded-[var(--radius-card)] border border-line p-3.5"
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-3 text-xs font-semibold text-muted">
            {i + 1}
          </span>
          <span className="grid gap-0.5">
            <b className="text-sm">{title}</b>
            <span className="text-xs text-muted">{text}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
