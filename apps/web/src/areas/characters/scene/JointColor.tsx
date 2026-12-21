import { useState } from "react";
import { ColorPicker, Popover } from "@/kit";
import { cn } from "@/lib/utils";

/** Bone colours to pick with one click: the templates' (spine, left, right, tail, head) and more. */
export const BONE_COLORS = [
  "#c4bccf",
  "#5aa2ff",
  "#ff8a4c",
  "#3fcfb4",
  "#f2c94c",
  "#4cd98a",
  "#b57bff",
  "#ff6b9a",
];

/** What a joint with no colour of its own is drawn in (the bone token's dark-theme value). */
const PLAIN = "#4cd98a";

/**
 * A joint's colour on the canvas and in the list: a swatch that opens a colour picker. The colour
 * is the editor's only; the game never draws bones.
 */
export function JointColor({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (color: string) => void;
}) {
  const [now, setNow] = useState<string | null>(null);
  return (
    <Popover
      align="start"
      className="w-60"
      trigger={
        <button
          type="button"
          aria-label="Bone colour"
          title="The bone's colour on the canvas"
          className="flex h-7 w-full items-center gap-2 rounded-[var(--radius-control)] border border-line-2 px-1.5 text-xs text-muted hover:border-faint"
        >
          <span
            className={cn(
              "size-4 rounded-[var(--radius-small)] border border-bone-line",
              !value && "bg-bone",
            )}
            style={value ? { background: now ?? value } : undefined}
          />
          {value ? (now ?? value) : "Plain"}
        </button>
      }
    >
      <ColorPicker
        value={now ?? value ?? PLAIN}
        swatches={BONE_COLORS}
        onChange={setNow}
        onCommit={(hex) => {
          setNow(null);
          onChange(hex);
        }}
      />
    </Popover>
  );
}
