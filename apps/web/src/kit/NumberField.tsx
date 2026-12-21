import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { evalNumber, onStep } from "./numberMath";

/** Wheel travel (pixels) for one step. */
const WHEEL_STEP = 40;
/** A pause this long (ms) ends a run of wheel steps: it commits as one change. */
const WHEEL_DONE = 1000;

/**
 * A number you can type or scrub: drag the label left/right (Unity-style), or scroll over the
 * label (or the field while typing in it). Typed maths works: `10+5`, and `+10`, `*2`, `/2`
 * change the value there now. Commits on blur, Enter, the end of a drag, letting go of an arrow
 * key or a pause in scrolling, so each is one undo step; `onLive` hears each value along the way, to show it as it changes.
 * Shift is ten times, Alt a tenth.
 */
export function NumberField({
  value,
  onCommit,
  onLive,
  label,
  min,
  max,
  step = 1,
  suffix,
  className,
  labelClassName,
}: {
  value: number;
  onCommit: (value: number) => void;
  /** Each value while scrubbing or scrolling, before the commit. */
  onLive?: (value: number) => void;
  label: string;
  /** The scrub label's own look (an axis colour). */
  labelClassName?: string;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null);
  useEffect(() => setDraft(String(value)), [value]);
  const root = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /** Values were sent live: the commit lands even if `value` already reads it. */
  const lived = useRef(false);
  const live = (n: number) => {
    setDraft(String(n));
    if (!onLive) return;
    lived.current = true;
    onLive(n);
  };

  const clamp = (n: number) =>
    Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min ?? Number.NEGATIVE_INFINITY, n));
  const commit = (raw: string) => {
    const n = evalNumber(suffix ? raw.replaceAll(suffix, "") : raw, value);
    if (n === null) {
      setDraft(String(value));
      return;
    }
    // A value already between steps (32.5 on a step of 1) keeps its finer steps: +10 is 42.5.
    const next = clamp(onStep(n, onStep(value, step) === value ? step : Math.min(step, 0.01)));
    setDraft(String(next));
    if (next !== value || lived.current) onCommit(next);
    lived.current = false;
  };

  // Scrolling over the label, or the field while typing in it, steps the value; a pause commits.
  const latest = useRef({ commit, clamp, live, step, value });
  latest.current = { commit, clamp, live, step, value };
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let run: { v: number; acc: number; timer: number } | null = null;
    const onWheel = (e: WheelEvent) => {
      const overLabel = grip.current?.contains(e.target as Node);
      if (!overLabel && document.activeElement !== input.current) return;
      e.preventDefault();
      const { commit, clamp, live, step, value } = latest.current;
      if (!run) run = { v: value, acc: 0, timer: 0 };
      const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : -e.deltaX;
      run.acc += e.deltaMode === 0 ? d : d * WHEEL_STEP;
      const n = Math.trunc(run.acc / WHEEL_STEP);
      if (n) {
        run.acc -= n * WHEEL_STEP;
        const factor = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
        run.v = clamp(onStep(run.v - n * step * factor, step));
        live(run.v);
      }
      window.clearTimeout(run.timer);
      const r = run;
      run.timer = window.setTimeout(() => {
        run = null;
        commit(String(r.v));
      }, WHEEL_DONE);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (run) {
        window.clearTimeout(run.timer);
        latest.current.commit(String(run.v));
      }
    };
  }, []);

  return (
    <div
      ref={root}
      className={cn(
        "flex h-[var(--control-h)] min-w-0 items-center overflow-hidden rounded-[var(--radius-control)] border border-line-2 bg-bg-2 focus-within:border-accent",
        className,
      )}
    >
      <span
        ref={grip}
        role="slider"
        tabIndex={-1}
        title="Drag or scroll to change (Shift: faster, Alt: finer)"
        aria-label={`${label} (drag to change)`}
        aria-valuenow={value}
        className={cn(
          "flex h-full cursor-ew-resize items-center pl-2 text-2xs font-semibold whitespace-nowrap text-faint select-none hover:text-fg",
          labelClassName,
        )}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, start: evalNumber(draft, value) ?? value, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          if (Math.abs(dx) > 2) d.moved = true;
          const factor = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
          const n = clamp(onStep(d.start + Math.round(dx / 4) * step * factor, step));
          if (String(n) !== draft) live(n);
        }}
        onPointerUp={() => {
          if (drag.current?.moved) commit(draft);
          drag.current = null;
        }}
      >
        {label}
      </span>
      <input
        ref={input}
        inputMode="decimal"
        aria-label={label}
        // Nothing typed: Mod+Z undoes the edit, not the field's text.
        data-app-undo={draft === String(value) ? "" : undefined}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => commit(draft)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(draft);
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            // Shown as it changes; letting go of the key is the one undo step.
            e.preventDefault();
            const now = evalNumber(draft, value) ?? value;
            live(clamp(now + (e.key === "ArrowUp" ? step : -step) * (e.shiftKey ? 10 : 1)));
          }
        }}
        onKeyUp={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") commit(draft);
        }}
        className="h-full w-full min-w-0 bg-transparent px-1.5 font-mono text-xs text-fg focus:outline-none"
      />
      {suffix ? <span className="pr-2 text-xs text-faint">{suffix}</span> : null}
    </div>
  );
}
