import { cn } from "@/lib/utils";

/**
 * A card to start something from: its illustrated picture filling the card, the name and one line
 * on top (Studio's Make cards, Testing's starters).
 */
export function PictureCard({
  art,
  name,
  summary,
  big,
  onClick,
}: {
  art: string | undefined;
  name: string;
  summary: string;
  big: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative isolate overflow-hidden rounded-[var(--radius-sheet)] bg-surface text-left ring-1 ring-line",
        "transition-[transform,box-shadow] duration-[var(--dur-panel)] ease-[var(--ease-out)]",
        "hover:-translate-y-0.5 hover:shadow-[var(--shadow)] hover:ring-line-2 focus-visible:ring-2 focus-visible:ring-iris",
        big ? "aspect-[16/9]" : "aspect-[4/3]",
      )}
    >
      {art ? (
        <img
          src={art}
          alt=""
          className="-z-10 absolute inset-0 size-full object-cover transition-transform duration-[var(--dur-panel)] ease-[var(--ease-out)] group-hover:scale-[1.05]"
        />
      ) : null}
      <div className="-z-10 absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-chrome/95 via-chrome/60 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 grid gap-0.5 p-3">
        <span className={cn("truncate font-semibold text-fg", big ? "text-base" : "text-sm")}>
          {name}
        </span>
        <span className="truncate text-muted text-xs">{summary}</span>
      </div>
    </button>
  );
}
