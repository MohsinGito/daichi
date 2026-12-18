import type { ThingState } from "@/generated/ThingState";
import { cn } from "@/lib/utils";

const STATE: Record<ThingState, { word: string; tone: string }> = {
  built: { word: "Built", tone: "bg-accent" },
  building: { word: "Being built", tone: "bg-iris" },
  designed: { word: "Designed, not built", tone: "bg-faint" },
};

/** How far a thing of the game is, as the game's page says it. */
export function StateLine({ state }: { state: ThingState }) {
  const s = STATE[state];
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted">
      <span aria-hidden className={cn("size-1.5 rounded-full", s.tone)} />
      {s.word}
    </span>
  );
}
