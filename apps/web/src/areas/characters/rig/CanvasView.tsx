import type { BodyFile } from "@daichi/runtime/rig";
import { Fragment } from "react";
import { Button, Tooltip } from "@/kit";
import { ChevronRight, EyeIcon, EyeOffIcon, PointerIcon } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { partName } from "../animate/words";
import { useJointView, type ViewKind } from "../scene/jointView";

/**
 * The canvas's show-and-pick switches, bottom right, the same in Build and Animate: an eye shows
 * or hides bones, pictures or others (hit boxes, masks, points), an arrow lets them be picked on
 * the canvas or not, and Names shows every bone's name. Kept per character while the app runs.
 */
export function ViewSwitches({ character, className }: { character: string; className?: string }) {
  const view = useJointView(character);
  const rows: { kind: ViewKind; label: string }[] = [
    { kind: "bones", label: "Bones" },
    { kind: "pictures", label: "Pictures" },
    { kind: "others", label: "Others" },
  ];
  return (
    <div
      data-float
      className={cn(
        "grid w-max cursor-default grid-cols-[auto_auto_auto] items-center gap-x-0.5 rounded-[var(--radius-card)] border border-line-2 bg-surface/85 py-1 pr-1 pl-2.5 text-xs shadow-float backdrop-blur-md",
        className,
      )}
    >
      {rows.map(({ kind, label }) => {
        const shown = view.shows(kind);
        const picks = view.picks(kind);
        return (
          <Fragment key={kind}>
            <span className={cn("pr-2", shown ? "text-fg" : "text-faint")}>{label}</span>
            <Toggle
              on={shown}
              label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
              onClick={() => view.setShow(kind, !shown)}
            >
              {shown ? <EyeIcon className="size-3.5" /> : <EyeOffIcon className="size-3.5" />}
            </Toggle>
            <Toggle
              on={picks}
              label={
                picks
                  ? `${label} can be picked on the canvas: click to stop`
                  : `${label} can't be picked on the canvas: click to allow`
              }
              onClick={() => view.setPick(kind, !picks)}
            >
              <PointerIcon className="size-3.5" />
            </Toggle>
          </Fragment>
        );
      })}
      <span className={cn("pr-2", view.names ? "text-fg" : "text-faint")}>Names</span>
      <Toggle
        on={view.names}
        label={view.names ? "Show only the picked bone's name" : "Show every bone's name"}
        onClick={() => view.setNames(!view.names)}
      >
        {view.names ? <EyeIcon className="size-3.5" /> : <EyeOffIcon className="size-3.5" />}
      </Toggle>
    </div>
  );
}

function Toggle({
  on,
  label,
  onClick,
  children,
}: {
  on: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip content={label} side="top">
      <button
        type="button"
        aria-label={label}
        aria-pressed={on}
        onClick={onClick}
        className={cn(
          "grid size-6 place-items-center rounded-[var(--radius-control)] transition-colors duration-[var(--dur-fast)] hover:bg-surface-3",
          on ? "text-fg" : "text-faint/70",
        )}
      >
        {children}
      </button>
    </Tooltip>
  );
}

/**
 * Where the picked joint (or layer) sits in the rig, along the canvas bottom: its chain from the
 * root, each name a button that picks that joint. Nothing shows when nothing is picked.
 */
export function PickPath({
  joints,
  joint,
  piece,
  onPick,
  className,
}: {
  joints: BodyFile["joints"];
  /** The picked joint, or the joint the picked layer moves with. */
  joint: string | null | undefined;
  /** The picked layer, shown last. */
  piece?: string | null | undefined;
  onPick: (joint: string) => void;
  className?: string;
}) {
  const chain: string[] = [];
  const seen = new Set<string>();
  let at = joint ? joints.find((j) => j.name === joint) : undefined;
  while (at && !seen.has(at.name)) {
    seen.add(at.name);
    chain.unshift(at.name);
    const up = at.parent;
    at = up ? joints.find((j) => j.name === up) : undefined;
  }
  if (!chain.length && !piece) return null;
  const last = piece ? null : chain[chain.length - 1];
  return (
    <nav
      data-float
      aria-label="Where the picked item sits"
      className={cn(
        "flex max-w-[min(70%,720px)] cursor-default items-center overflow-x-auto rounded-full border border-line-2 bg-surface/85 px-1 py-0.5 text-xs whitespace-nowrap shadow-float backdrop-blur-md",
        className,
      )}
    >
      {chain.map((name, i) => (
        <Fragment key={name}>
          {i ? <ChevronRight className="size-3 shrink-0 text-faint" /> : null}
          <button
            type="button"
            title={`Pick ${partName(name)}`}
            onClick={() => onPick(name)}
            className={cn(
              "rounded-full px-1.5 py-0.5 hover:bg-surface-3 hover:text-fg",
              name === last ? "font-medium text-fg" : "text-muted",
            )}
          >
            {partName(name)}
          </button>
        </Fragment>
      ))}
      {piece ? (
        <>
          {chain.length ? <ChevronRight className="size-3 shrink-0 text-faint" /> : null}
          <span className="px-1.5 py-0.5 font-medium text-fg">{partName(piece)}</span>
        </>
      ) : null}
    </nav>
  );
}

/**
 * Switches for turning and moving joints, the same in Build and Animate: **Children stay put**
 * leaves the joints below where they are; **Pictures stay put** (the rest pose only, `art`) moves
 * just the bone, to fix where a joint sits after the art is placed.
 */
export function StayPut({ character, art = false }: { character: string; art?: boolean }) {
  const view = useJointView(character);
  const { keepKids, keepArt } = view.edits;
  const toggle = (on: boolean, label: string, title: string, set: () => void) => (
    <Button
      key={label}
      size="sm"
      variant="ghost"
      aria-pressed={on}
      title={title}
      onClick={set}
      className={cn(on ? "bg-surface-3 text-fg" : "text-muted")}
    >
      {label}
    </Button>
  );
  return (
    <>
      {toggle(keepKids, "Children stay put", "The joints below stay where they are", () =>
        view.setEdits({ keepKids: !keepKids }),
      )}
      {art
        ? toggle(
            keepArt,
            "Pictures stay put",
            "Only the bone moves; the pictures stay where they are drawn",
            () => view.setEdits({ keepArt: !keepArt }),
          )
        : null}
    </>
  );
}
