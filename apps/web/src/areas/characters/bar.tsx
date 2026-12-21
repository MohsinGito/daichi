import { createContext, type ReactNode, useContext } from "react";

/** The character's own controls for its bar: undo and Save. */
export const BarParts = createContext<{ actions: ReactNode } | null>(null);

/**
 * A rigged character's one row, over the canvas and level with the panels' heads: the view's own
 * controls on the left (the poses, the outfits), a move's transport in the middle, undo
 * and Save on the right.
 */
export function CharacterBar({ children, center }: { children?: ReactNode; center?: ReactNode }) {
  const parts = useContext(BarParts);
  return (
    <div className="relative z-30 grid h-10 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-line px-1.5">
      <div className="flex min-w-0 items-center gap-1">{children}</div>
      <div className="flex items-center gap-2">{center}</div>
      <div className="flex min-w-0 items-center justify-end gap-1">{parts?.actions}</div>
    </div>
  );
}

/** A view with nothing to edit yet (loading, empty), under the bar so the switch stays put. */
export function WithBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <CharacterBar />
      {children}
    </div>
  );
}
