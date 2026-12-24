import type { KeyKind } from "@daichi/runtime/rig";
import { useEffect, useState } from "react";
import { Button, IconButton, Menu, Tooltip } from "@/kit";
import {
  ClipboardPasteIcon,
  Copy,
  CurveBezierIcon,
  CurveLinearIcon,
  CurveSteppedIcon,
  FilterIcon,
  KeyIcon,
  PointerIcon,
  Scissors,
  Trash2,
} from "@/kit/icons";
import { cn } from "@/lib/utils";

/** What the timeline's filter can show: a property type, the poses or beats, or the stage tool's. */
export type SheetFilter =
  | "rotate"
  | "move"
  | "scale"
  | "shear"
  | "color"
  | "look"
  | "order"
  | "follow"
  | "bend"
  | "poses"
  | "beats"
  | "tool";

export const FILTER_WORDS: [SheetFilter, string][] = [
  ["rotate", "Rotate"],
  ["move", "Move"],
  ["scale", "Scale"],
  ["shear", "Shear"],
  ["color", "Colour"],
  ["look", "Look"],
  ["order", "Order"],
  ["follow", "Path / Follow"],
  ["bend", "Bend"],
  ["poses", "Poses"],
  ["beats", "Beats"],
  ["tool", "Current tool"],
];

/** How a key drag acts when no key is held: Shift brings later keys, Offset wraps round the loop. */
export type DragToggle = "shift" | "offset" | "adjust";

const Sep = () => <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line-2" />;

/**
 * The timeline's tools, in one row in Spine's order: filter, select and key what's shown; copy,
 * cut, delete, paste; the picked keys' curve; Shift, Offset and Adjust; the loop range.
 */
export function SheetTools({
  filter,
  onFilter,
  onFilterFlip,
  onSelect,
  onKeyShown,
  picked,
  canPaste,
  onCopy,
  onCut,
  onDelete,
  onPaste,
  kind,
  canKind,
  onKind,
  toggles,
  onToggle,
  loop,
  frame,
  total,
  onLoop,
}: {
  /** The kinds shown (null: all). */
  filter: ReadonlySet<SheetFilter> | null;
  onFilter: (next: ReadonlySet<SheetFilter> | null) => void;
  /** Right-click: the last filter, or all again. */
  onFilterFlip: () => void;
  onSelect: () => void;
  onKeyShown: () => void;
  /** How many keys are picked. */
  picked: number;
  canPaste: boolean;
  onCopy: () => void;
  onCut: () => void;
  onDelete: () => void;
  onPaste: () => void;
  /** The curve the picked keys share, if one. */
  kind: KeyKind | null;
  canKind: boolean;
  onKind: (kind: KeyKind) => void;
  toggles: ReadonlySet<DragToggle>;
  onToggle: (t: DragToggle) => void;
  loop: { from: number; to: number } | null;
  frame: number;
  total: number;
  onLoop: (range: { from: number; to: number } | null) => void;
}) {
  const flip = (k: SheetFilter) => {
    const next = new Set(filter ?? []);
    if (!next.delete(k)) next.add(k);
    onFilter(next.size ? next : null);
  };
  const f = Math.round(frame);
  // Spine's End frame plays; ours is where the loop starts again (one after).
  const setStart = (v: number | null) =>
    onLoop(v === null ? null : order(v, loop ? loop.to - 1 : Math.max(v, total - 1)));
  const setEnd = (v: number | null) => onLoop(v === null ? null : order(loop ? loop.from : 0, v));

  return (
    <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto pl-2 [scrollbar-width:none]">
      <Menu
        align="start"
        trigger={
          <IconButton
            size="sm"
            icon={FilterIcon}
            label="Filter rows · right-click: all or the last filter"
            active={Boolean(filter)}
            onContextMenu={(e) => {
              e.preventDefault();
              onFilterFlip();
            }}
          />
        }
        items={[
          ...FILTER_WORDS.map(([k, label]) => ({
            label,
            checked: !filter || filter.has(k),
            onSelect: () => flip(k),
          })),
          "separator" as const,
          { label: "Show all", onSelect: () => onFilter(null), disabled: !filter },
        ]}
      />
      <IconButton
        size="sm"
        icon={PointerIcon}
        label="Select the joints of the rows shown"
        onClick={onSelect}
      />
      <IconButton
        size="sm"
        icon={KeyIcon}
        label="Key shown: key every row shown here, as it is now"
        shortcut="Mod+Shift+L"
        onClick={onKeyShown}
      />
      <Sep />
      <IconButton
        size="sm"
        icon={Copy}
        label="Copy keys"
        shortcut="Mod+C"
        disabled={!picked}
        onClick={onCopy}
      />
      <IconButton
        size="sm"
        icon={Scissors}
        label="Cut keys"
        shortcut="Mod+X"
        disabled={!picked}
        onClick={onCut}
      />
      <IconButton
        size="sm"
        icon={Trash2}
        label="Delete keys"
        shortcut="⌫"
        disabled={!picked}
        onClick={onDelete}
      />
      <IconButton
        size="sm"
        icon={ClipboardPasteIcon}
        label="Paste keys at the playhead"
        shortcut="Mod+V"
        disabled={!canPaste}
        onClick={onPaste}
      />
      <Sep />
      <IconButton
        size="sm"
        icon={CurveSteppedIcon}
        label="Stepped: hold until the next key"
        disabled={!canKind}
        active={canKind && kind === "step"}
        onClick={() => onKind("step")}
      />
      <IconButton
        size="sm"
        icon={CurveLinearIcon}
        label="Linear: a straight line to the next key"
        disabled={!canKind}
        active={canKind && kind === "linear"}
        onClick={() => onKind("linear")}
      />
      <IconButton
        size="sm"
        icon={CurveBezierIcon}
        label="Bezier: a smooth curve (again resets its handles)"
        disabled={!canKind}
        active={canKind && kind === "smooth"}
        onClick={() => onKind("smooth")}
      />
      <Sep />
      {(
        [
          ["shift", "Shift", "Shift: a dragged key brings the keys after it (or hold Alt)"],
          [
            "offset",
            "Offset",
            "Offset: dragged keys wrap round the loop, with a key where it loops (or hold ⌘Alt)",
          ],
          ["adjust", "Adjust", "Adjust: moving a part on the stage moves all its picked keys"],
        ] as const
      ).map(([t, word, hint]) => (
        <Tooltip key={t} content={hint}>
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={toggles.has(t)}
            className={cn(toggles.has(t) && "bg-selected text-fg hover:bg-selected-2")}
            onClick={() => onToggle(t)}
          >
            {word}
          </Button>
        </Tooltip>
      ))}
      <Sep />
      <LoopEnd
        word="Start"
        hint="Loop start: click to set it at the playhead (again to clear)"
        value={loop ? loop.from : null}
        onClick={() => setStart(loop?.from === f ? null : f)}
        onType={setStart}
      />
      <LoopEnd
        word="End"
        hint="Loop end: click to set it at the playhead (again to clear)"
        value={loop ? loop.to - 1 : null}
        onClick={() => setEnd(loop && loop.to - 1 === f ? null : f)}
        onType={setEnd}
      />
    </div>
  );
}

/** A loop range from two frames typed either way round (`to` is one past the last frame). */
const order = (a: number, b: number) => ({ from: Math.min(a, b), to: Math.max(a, b) + 1 });

/** A loop end: its word sets it at the playhead; the box takes a frame (empty clears the range). */
function LoopEnd({
  word,
  hint,
  value,
  onClick,
  onType,
}: {
  word: string;
  hint: string;
  value: number | null;
  onClick: () => void;
  onType: (v: number | null) => void;
}) {
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  useEffect(() => setDraft(value === null ? "" : String(value)), [value]);
  const commit = () => {
    const t = draft.trim();
    if (!t) return value === null ? undefined : onType(null);
    const n = Math.round(Number(t));
    if (Number.isFinite(n) && n >= 0) onType(n);
    else setDraft(value === null ? "" : String(value));
  };
  return (
    <span className="flex shrink-0 items-center">
      <Tooltip content={hint}>
        <Button
          size="sm"
          variant="ghost"
          className={cn("px-1.5", value !== null && "text-fg")}
          onClick={onClick}
        >
          {word}
        </Button>
      </Tooltip>
      <input
        aria-label={`Loop ${word.toLowerCase()} frame`}
        value={draft}
        placeholder="–"
        inputMode="numeric"
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          else if (e.key === "Escape") {
            setDraft(value === null ? "" : String(value));
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="h-6 w-10 rounded-[var(--radius-control)] border border-line bg-surface px-1 text-center font-mono text-2xs text-fg tabular-nums outline-none placeholder:text-faint focus:border-accent"
      />
    </span>
  );
}
