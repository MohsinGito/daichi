import type { CurveChannel } from "@daichi/runtime/rig";
import { useEffect, useRef, useState } from "react";
import { ContextMenu, type MenuItem } from "@/kit";
import { cn } from "@/lib/utils";

/** One channel of a joint in the curve view, in the units it shows (scale as %). */
export interface GraphChannel {
  id: string;
  joint: string;
  ch: CurveChannel;
  label: string;
  /** Its keys; anchors at poses have no id (they bend, but aren't picked). */
  keys: { id: string | null; frame: number; value: number; in: number; out: number }[];
  /** How the change plays: [frame, value] pairs. */
  line: [number, number][];
}

/** Each channel's line colour (the same in the list beside it). */
export const CHANNEL_TONE: Record<CurveChannel, string> = {
  rotate: "text-iris",
  x: "text-bad",
  y: "text-ok",
  scaleX: "text-warn",
  scaleY: "text-info",
  shearX: "text-muted",
  shearY: "text-faint",
};

const PAD_Y = 14;
const HANDLE = 34;
const VALUE_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

type Drag =
  | { kind: "keys"; x: number; y: number; ids: string[]; moved: boolean; dF: number; dV: number }
  | {
      kind: "slope";
      channel: GraphChannel;
      frame: number;
      side: "in" | "out";
      broken: boolean;
      cx: number;
      cy: number;
    }
  | { kind: "box"; x: number; y: number; add: boolean; moved: boolean }
  | null;

/**
 * The curve view (Spine's graph): the picked joints' channels as lines over time, in the change
 * they add on top of the poses (0 is the pose; dashed lines are the poses, where changes ease
 * back). Drag keys up, down and along; drag a picked key's handles to bend the curve through it
 * (Alt bends one side only); box-pick on empty space; double-click a key to delete it;
 * right-click for Ease in, Ease out, Flat and Bounce.
 */
export function CurveGraph({
  channels,
  hidden,
  lane,
  per,
  pad,
  poses,
  keySel,
  keyMenu,
  onSelectKeys,
  onDragKeys,
  onSlopes,
  onDeleteKeys,
  onScrub,
}: {
  channels: GraphChannel[];
  hidden: ReadonlySet<string>;
  lane: number;
  per: number;
  pad: number;
  /** Pose frames on screen. */
  poses: number[];
  keySel: ReadonlySet<string>;
  keyMenu: (MenuItem | "separator")[];
  onSelectKeys: (ids: string[], mode: "replace" | "add" | "toggle") => void;
  /** Picked keys moved by whole frames and a value (in the shown units) from where the drag began. */
  onDragKeys: (ids: string[], frames: number, value: number, done: boolean) => void;
  onSlopes: (
    channel: GraphChannel,
    frame: number,
    slopes: { in?: number; out?: number },
    done: boolean,
  ) => void;
  onDeleteKeys: (ids: string[]) => void;
  onScrub: (frame: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(160);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(Math.max(80, el.clientHeight)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const drag = useRef<Drag>(null);
  const [band, setBand] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const shown = channels.filter((c) => !hidden.has(c.id));
  let lo = 0;
  let hi = 0;
  for (const c of shown) {
    for (const [, v] of c.line) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    for (const k of c.keys) {
      lo = Math.min(lo, k.value);
      hi = Math.max(hi, k.value);
    }
  }
  if (hi - lo < 2) {
    const mid = (hi + lo) / 2;
    lo = mid - 1;
    hi = mid + 1;
  }
  const span = hi - lo;
  lo -= span * 0.1;
  hi += span * 0.1;
  const py = (height - PAD_Y * 2) / (hi - lo);
  const x = (f: number) => pad + f * per;
  const y = (v: number) => PAD_Y + (hi - v) * py;
  const step = VALUE_STEPS.find((s) => s * py >= 26) ?? 5000;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step)
    ticks.push(Math.round(v * 100) / 100);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = box.current?.getBoundingClientRect();
    return { px: e.clientX - (r?.left ?? 0), py: e.clientY - (r?.top ?? 0) };
  };
  const picked = shown.flatMap((c) =>
    c.keys.filter((k) => k.id && keySel.has(k.id)).map((k) => ({ c, k })),
  );

  return (
    <ContextMenu items={keyMenu}>
      <div
        ref={box}
        className="relative h-full touch-none select-none"
        style={{ width: lane }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const { px, py: pyy } = local(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            kind: "box",
            x: px,
            y: pyy,
            add: e.shiftKey || e.metaKey || e.ctrlKey,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || e.buttons !== 1) return;
          const { px, py: pyy } = local(e);
          if (d.kind === "keys") {
            const dx = px - d.x;
            const dy = pyy - d.y;
            if (!d.moved && Math.hypot(dx, dy) < 4) return;
            d.moved = true;
            d.dF = Math.abs(dx) < 6 ? 0 : Math.round(dx / per);
            d.dV = Math.abs(dy) < 4 ? 0 : Math.round((-dy / py) * 10) / 10;
            onDragKeys(d.ids, d.dF, d.dV, false);
          } else if (d.kind === "slope") {
            const dx = (px - d.cx) / per;
            const dy = -(pyy - d.cy) / py;
            const along = d.side === "out" ? Math.max(0.05, dx) : Math.min(-0.05, dx);
            const s = dy / along;
            onSlopes(d.channel, d.frame, d.broken ? { [d.side]: s } : { in: s, out: s }, false);
          } else {
            if (!d.moved && Math.hypot(px - d.x, pyy - d.y) < 4) return;
            d.moved = true;
            const r = {
              x: Math.min(px, d.x),
              y: Math.min(pyy, d.y),
              w: Math.abs(px - d.x),
              h: Math.abs(pyy - d.y),
            };
            setBand(r);
            const hit = shown.flatMap((c) =>
              c.keys.flatMap((k) => {
                const kx = x(k.frame);
                const ky = y(k.value);
                return k.id && kx >= r.x && kx <= r.x + r.w && ky >= r.y && ky <= r.y + r.h
                  ? [k.id]
                  : [];
              }),
            );
            onSelectKeys(hit, d.add ? "add" : "replace");
          }
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          setBand(null);
          if (!d) return;
          if (d.kind === "keys" && d.moved) onDragKeys(d.ids, d.dF, d.dV, true);
          else if (d.kind === "slope") {
            const { px, py: pyy } = local(e);
            const dx = (px - d.cx) / per;
            const dy = -(pyy - d.cy) / py;
            const along = d.side === "out" ? Math.max(0.05, dx) : Math.min(-0.05, dx);
            const s = dy / along;
            onSlopes(d.channel, d.frame, d.broken ? { [d.side]: s } : { in: s, out: s }, true);
          } else if (d.kind === "box" && !d.moved) {
            if (!d.add) onSelectKeys([], "replace");
            onScrub(Math.max(0, Math.round((d.x - pad) / per)));
          }
        }}
      >
        <svg
          className="absolute inset-0 h-full w-full overflow-visible"
          role="img"
          aria-label="Curves"
        >
          {ticks.map((v) => (
            <g key={v}>
              <line
                x1={0}
                x2={lane}
                y1={y(v)}
                y2={y(v)}
                className={v === 0 ? "stroke-line-2" : "stroke-line/60"}
                strokeWidth={1}
              />
              <text x={4} y={y(v) - 3} className="fill-faint font-mono text-[9px]">
                {v}
              </text>
            </g>
          ))}
          {poses.map((f) => (
            <line
              key={`p${f}`}
              x1={x(f)}
              x2={x(f)}
              y1={0}
              y2={height}
              className="stroke-accent/30"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          ))}
          {shown.map((c) => (
            <polyline
              key={c.id}
              points={c.line.map(([f, v]) => `${x(f)},${y(v)}`).join(" ")}
              className={cn("pointer-events-none fill-none stroke-current", CHANNEL_TONE[c.ch])}
              strokeWidth={1.5}
            />
          ))}
          {picked.slice(0, 12).map(({ c, k }) => {
            const handle = (side: "in" | "out") => {
              const s = side === "in" ? k.in : k.out;
              const vx = per;
              const vy = -s * py;
              const len = Math.hypot(vx, vy) || 1;
              const dir = side === "out" ? 1 : -1;
              return [
                x(k.frame) + (dir * vx * HANDLE) / len,
                y(k.value) + (dir * vy * HANDLE) / len,
              ] as const;
            };
            return (["in", "out"] as const).map((side) => {
              const [hx, hy] = handle(side);
              return (
                <g key={`${k.id}-${side}`}>
                  <line
                    x1={x(k.frame)}
                    y1={y(k.value)}
                    x2={hx}
                    y2={hy}
                    className="pointer-events-none stroke-muted"
                    strokeWidth={1}
                  />
                  <circle
                    cx={hx}
                    cy={hy}
                    r={4}
                    className="cursor-grab fill-surface stroke-fg"
                    strokeWidth={1.5}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      box.current?.setPointerCapture(e.pointerId);
                      drag.current = {
                        kind: "slope",
                        channel: c,
                        frame: k.frame,
                        side,
                        broken: e.altKey || Math.abs(k.in - k.out) > 1e-3,
                        cx: x(k.frame),
                        cy: y(k.value),
                      };
                    }}
                  >
                    <title>{`Drag to bend · Alt: this side only`}</title>
                  </circle>
                </g>
              );
            });
          })}
          {shown.map((c) =>
            c.keys.map((k) => {
              const on = Boolean(k.id && keySel.has(k.id));
              return (
                // biome-ignore lint/a11y/noStaticElementInteractions: keys are picked and dragged
                <circle
                  key={`${c.id}@${k.frame}`}
                  cx={x(k.frame)}
                  cy={y(k.value)}
                  r={k.id ? 4.5 : 3}
                  className={cn(
                    k.id ? "cursor-pointer" : "pointer-events-none",
                    on
                      ? "fill-accent stroke-accent"
                      : k.id
                        ? cn("fill-current stroke-bg", CHANNEL_TONE[c.ch])
                        : "fill-bg stroke-faint",
                  )}
                  strokeWidth={1.5}
                  onPointerDown={(e) => {
                    if (!k.id) return;
                    e.stopPropagation();
                    if (e.button === 2) {
                      if (!on) onSelectKeys([k.id], "replace");
                      return;
                    }
                    if (e.button !== 0) return;
                    if (e.shiftKey || e.metaKey || e.ctrlKey) {
                      onSelectKeys([k.id], "toggle");
                      return;
                    }
                    if (!on) onSelectKeys([k.id], "replace");
                    box.current?.setPointerCapture(e.pointerId);
                    const { px, py: pyy } = local(e);
                    drag.current = {
                      kind: "keys",
                      x: px,
                      y: pyy,
                      ids: on ? [...keySel] : [k.id],
                      moved: false,
                      dF: 0,
                      dV: 0,
                    };
                  }}
                  onDoubleClick={() => k.id && onDeleteKeys([k.id])}
                >
                  <title>{`${c.label} · frame ${Math.round(k.frame)} · ${Math.round(k.value * 10) / 10}`}</title>
                </circle>
              );
            }),
          )}
        </svg>
        {band ? (
          <div
            className="pointer-events-none absolute rounded-[2px] border border-accent/70 bg-accent/10"
            style={{ left: band.x, top: band.y, width: band.w, height: band.h }}
          />
        ) : null}
      </div>
    </ContextMenu>
  );
}
