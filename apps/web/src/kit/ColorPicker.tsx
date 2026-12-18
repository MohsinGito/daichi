import { type CSSProperties, type PointerEvent, type ReactNode, useState } from "react";
import { type Hsv, hexToHsv, hsvToHex, parseHex } from "@/lib/color";
import { cn } from "@/lib/utils";
import { IconButton } from "./Button";
import { Input } from "./Input";
import { PipetteIcon } from "./icons";

const unit = (v: number) => Math.min(1, Math.max(0, v));

// Picture colours, not interface colours: the rainbow of the hue strip and the square's fades.
const HUES = `linear-gradient(to right, ${[0, 60, 120, 180, 240, 300, 360]
  .map((h) => `hsl(${h} 100% 50%)`)
  .join(", ")})`;
const TO_WHITE = "linear-gradient(to right, white, transparent)";
const TO_BLACK = "linear-gradient(to top, black, transparent)";

/**
 * A colour picker drawn in the page (no system window): a square for how strong and how bright,
 * a strip for the hue, the colour's code, and colours to pick with one click. `onChange` fires
 * on every change (a drag in progress too); `onCommit` once a colour is chosen: the drag ends, a
 * swatch is clicked, a code is entered. With `onEyedropper` it shows an eyedropper button
 * (`eyedropping`: it is on): the place it sits in lets the user take a colour from what is on
 * screen, and can pass the colour under the eyedropper as `value` meanwhile.
 */
export function ColorPicker({
  value,
  onChange,
  onCommit,
  onEyedropper,
  eyedropping = false,
  swatches = [],
  className,
}: {
  /** `#rrggbb`. */
  value: string;
  onChange: (hex: string) => void;
  onCommit?: (hex: string) => void;
  onEyedropper?: () => void;
  eyedropping?: boolean;
  swatches?: string[];
  className?: string;
}) {
  // A grey or black has no hue of its own, so the spot last picked here is kept while it still
  // gives this colour.
  const [kept, setKept] = useState<Hsv>(() => hexToHsv(value));
  const hsv = hsvToHex(kept) === value ? kept : hexToHsv(value);
  /** The code being typed (the colour's own code when not typing). */
  const [typed, setTyped] = useState<string | null>(null);

  const pick = (next: Hsv, done = false) => {
    const hex = hsvToHex(next);
    setKept(next);
    if (hex !== value) onChange(hex);
    if (done) onCommit?.(hex);
  };
  const commit = () => onCommit?.(value);

  return (
    <div className={cn("grid gap-2.5", className)}>
      <Pad
        label="Colour strength and brightness"
        now={Math.round(hsv.s * 100)}
        className="h-32 rounded-[var(--radius-control)] border border-line-2"
        style={{ background: `hsl(${hsv.h} 100% 50%)` }}
        onMove={(x, y) => pick({ h: hsv.h, s: x, v: 1 - y })}
        onKey={(dx, dy) =>
          pick({ h: hsv.h, s: unit(hsv.s + dx / 100), v: unit(hsv.v - dy / 100) }, true)
        }
        onEnd={commit}
      >
        <span className="absolute inset-0 rounded-[inherit]" style={{ background: TO_WHITE }} />
        <span className="absolute inset-0 rounded-[inherit]" style={{ background: TO_BLACK }} />
        <Thumb x={hsv.s} y={1 - hsv.v} color={value} />
      </Pad>
      <Pad
        label="Hue"
        now={Math.round(hsv.h)}
        max={360}
        className="h-3 rounded-full border border-line-2"
        style={{ background: HUES }}
        onMove={(x) => pick({ ...hsv, h: x * 360 })}
        onKey={(dx) => pick({ ...hsv, h: Math.min(360, Math.max(0, hsv.h + dx)) }, true)}
        onEnd={commit}
      >
        <Thumb x={hsv.h / 360} y={0.5} color={`hsl(${hsv.h} 100% 50%)`} />
      </Pad>
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden
          className="size-7 shrink-0 rounded-[var(--radius-control)] border border-line-2"
          style={{ background: value }}
        />
        <Input
          aria-label="Colour code"
          value={typed ?? value.toUpperCase()}
          spellCheck={false}
          onChange={(e) => {
            setTyped(e.target.value);
            const hex = parseHex(e.target.value);
            if (hex) pick(hexToHsv(hex));
          }}
          onBlur={() => {
            if (typed !== null && parseHex(typed)) commit();
            setTyped(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="min-w-0 flex-1 font-mono text-xs"
        />
        {onEyedropper ? (
          <IconButton
            icon={PipetteIcon}
            label="Take a colour from the picture"
            active={eyedropping}
            onClick={onEyedropper}
          />
        ) : null}
      </div>
      {swatches.length ? (
        <div className="grid grid-cols-6 gap-1.5">
          {swatches.map((c) => (
            <button
              key={c}
              type="button"
              title={c.toUpperCase()}
              aria-label={`Colour ${c}`}
              aria-pressed={c === value}
              onClick={() => pick(hexToHsv(c), true)}
              className={cn(
                "aspect-square cursor-pointer rounded-[var(--radius-small)] border transition-transform duration-[var(--dur-fast)] hover:scale-110",
                c === value ? "border-accent ring-1 ring-accent" : "border-line-2",
              )}
              style={{ background: c }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** A surface that says where it is pressed or dragged (0–1 across and down) and which arrow keys. */
function Pad({
  label,
  now,
  max = 100,
  className,
  style,
  onMove,
  onKey,
  onEnd,
  children,
}: {
  label: string;
  /** Its value for screen readers, 0 to `max`. */
  now: number;
  max?: number;
  className?: string;
  style?: CSSProperties;
  onMove: (x: number, y: number) => void;
  /** Arrow keys, in steps (ten with Shift): right and down are positive. */
  onKey: (dx: number, dy: number) => void;
  onEnd: () => void;
  children: ReactNode;
}) {
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onMove(unit((e.clientX - r.left) / r.width), unit((e.clientY - r.top) / r.height));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={now}
      className={cn(
        "relative cursor-crosshair touch-none select-none focus-visible:outline-2 focus-visible:outline-accent",
        className,
      )}
      style={style}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        at(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e);
      }}
      onPointerUp={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        e.currentTarget.releasePointerCapture(e.pointerId);
        onEnd();
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
        const dy = e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0;
        if (!dx && !dy) return;
        e.preventDefault();
        onKey(dx, dy);
      }}
    >
      {children}
    </div>
  );
}

/** The ring that marks the picked spot, 0–1 across and down its pad. */
function Thumb({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-fg shadow-raised ring-1 ring-bg"
      style={{ left: `${x * 100}%`, top: `${y * 100}%`, background: color }}
    />
  );
}
