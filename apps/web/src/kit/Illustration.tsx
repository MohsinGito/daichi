import { cn } from "@/lib/utils";
import { ART, type IllustrationName } from "./illustrations.generated";

export type { IllustrationName } from "./illustrations.generated";

/**
 * Line illustrations for tiles with no picture yet (doc 13): the set in `illustrations/`, generated
 * by `npm run gen:icons -w @daichi/web`. Lines are currentColor; the accent parts use --accent and
 * AI parts --iris.
 */
export function Illustration({ name, className }: { name: IllustrationName; className?: string }) {
  return (
    <svg
      viewBox="0 0 144 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      {ART[name]}
    </svg>
  );
}
