import type { BodyFile, Pt } from "@daichi/runtime/rig";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { addCorner, directionTo, moveCorner, type Other, othersOf, removeCorner } from "./others";

/** How near (screen px) a press must be to a corner or an edge to take it. */
const GRAB = 7;
/** A point's direction arrow, screen px. */
const ARROW = 28;

/** A shape being clicked out on the canvas: a new hit box or mask. */
export interface Drawing {
  kind: "hitbox" | "mask";
}

/**
 * Build's hit boxes, masks and points on the canvas (canvas px, drawn the same size at any zoom).
 * A click picks one. On the picked shape: drag a corner to move it, press its edge to add a
 * corner, double-click a corner to take it away, drag inside to move it all. On the picked point:
 * drag its cross to move it and its arrow to turn it. While `drawing`, clicks put down a new
 * shape's corners; the first corner, a double-click or Enter closes it, Esc lets it go.
 */
export function OthersOverlay({
  body,
  zoom,
  world,
  picked,
  pickable,
  editable,
  onPick,
  onChange,
  drawing,
  onDrawn,
}: {
  body: BodyFile;
  zoom: number;
  world: (e: { clientX: number; clientY: number }) => Pt;
  picked: string | null;
  /** They can be picked on the canvas (the Others switch). */
  pickable: boolean;
  /** The picked one can be changed (the Joints tool). */
  editable: boolean;
  onPick: (name: string) => void;
  /** A changed shape or point; `local`: a drag still going. */
  onChange: (
    name: string,
    change: { polygon?: Pt[]; at?: Pt; rotate?: number },
    local: boolean,
  ) => void;
  drawing: Drawing | null;
  /** The new shape's corners, or null when it was let go. */
  onDrawn: (polygon: Pt[] | null) => void;
}) {
  const z = zoom || 1;
  const s = (p: Pt): Pt => [p[0] * z, p[1] * z];
  const drag = useRef<
    | { kind: "corner"; name: string; i: number; poly: Pt[] }
    | { kind: "shape"; name: string; from: Pt; poly: Pt[] }
    | { kind: "point"; name: string; from: Pt; at: Pt }
    | { kind: "turn"; name: string; at: Pt }
    | null
  >(null);
  const last = useRef<{
    name: string;
    change: { polygon?: Pt[]; at?: Pt; rotate?: number };
  } | null>(null);
  const [corners, setCorners] = useState<Pt[]>([]);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const items = othersOf(body);

  // Drawing: Enter closes the shape, Esc lets it go.
  const latest = useRef({ corners, onDrawn });
  latest.current = { corners, onDrawn };
  useEffect(() => {
    if (!drawing) {
      setCorners([]);
      return;
    }
    const down = (e: KeyboardEvent) => {
      const { corners: c, onDrawn: done } = latest.current;
      if (e.key === "Escape") done(null);
      else if (e.key === "Enter" && c.length >= 3) done(c);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [drawing]);

  const send = (name: string, change: { polygon?: Pt[]; at?: Pt; rotate?: number }) => {
    last.current = { name, change };
    onChange(name, change, true);
  };
  const start = (e: React.PointerEvent, d: NonNullable<typeof drag.current>) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = d;
    last.current = null;
  };

  const shapeDown = (e: React.PointerEvent, o: Other & { polygon: Pt[] }) => {
    if (e.button !== 0) return;
    if (o.name !== picked || !editable) {
      e.stopPropagation();
      onPick(o.name);
      return;
    }
    const at = world(e);
    const near = o.polygon.findIndex((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) * z < GRAB);
    if (near >= 0) return start(e, { kind: "corner", name: o.name, i: near, poly: o.polygon });
    const grown = addCorner(o.polygon, at, GRAB / z);
    if (grown) {
      const i = grown.findIndex((p, k) => p !== o.polygon[k]);
      onChange(o.name, { polygon: grown }, true);
      return start(e, { kind: "corner", name: o.name, i, poly: grown });
    }
    start(e, { kind: "shape", name: o.name, from: at, poly: o.polygon });
  };

  return (
    <svg
      className={cn(
        "absolute inset-0 size-full overflow-visible",
        drawing ? "cursor-crosshair" : "pointer-events-none",
      )}
      role="img"
      aria-label={
        drawing
          ? "Click out the shape: click the first corner, double-click or press Enter to close it"
          : "Hit boxes, masks and points"
      }
      onPointerDown={(e) => {
        if (!drawing || e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        const at = world(e);
        const first = corners[0];
        if (
          first &&
          corners.length >= 3 &&
          Math.hypot(first[0] - at[0], first[1] - at[1]) * z < GRAB * 1.5
        )
          onDrawn(corners);
        else setCorners((c) => [...c, [Math.round(at[0] * 10) / 10, Math.round(at[1] * 10) / 10]]);
      }}
      onDoubleClick={(e) => {
        if (!drawing) return;
        e.stopPropagation();
        // The double-click's second press put down one corner too many.
        const c = corners.slice(0, -1);
        if (c.length >= 3) onDrawn(c);
      }}
      onPointerMove={(e) => {
        const at = world(e);
        if (drawing) setCursor(at);
        const d = drag.current;
        if (!d) return;
        if (d.kind === "corner") send(d.name, { polygon: moveCorner(d.poly, d.i, at) });
        else if (d.kind === "shape") {
          const [dx, dy] = [at[0] - d.from[0], at[1] - d.from[1]];
          send(d.name, {
            polygon: d.poly.map((p) => [
              Math.round((p[0] + dx) * 10) / 10,
              Math.round((p[1] + dy) * 10) / 10,
            ]),
          });
        } else if (d.kind === "point")
          send(d.name, {
            at: [
              Math.round((d.at[0] + at[0] - d.from[0]) * 10) / 10,
              Math.round((d.at[1] + at[1] - d.from[1]) * 10) / 10,
            ],
          });
        else send(d.name, { rotate: directionTo(d.at, at) });
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d && last.current) onChange(last.current.name, last.current.change, false);
        last.current = null;
      }}
      onPointerLeave={() => setCursor(null)}
    >
      <g transform={`scale(${1 / z})`}>
        {items.map((o) => {
          const on = o.name === picked;
          const live =
            pickable && !drawing ? "pointer-events-auto cursor-pointer" : "pointer-events-none";
          if (o.kind === "point") {
            const [x, y] = s(o.at);
            const r = ((o.rotate ?? 0) * Math.PI) / 180;
            const tip: Pt = [x + Math.cos(r) * ARROW, y - Math.sin(r) * ARROW];
            return (
              <g key={`p:${o.name}`} className={on ? "text-[var(--accent)]" : "text-iris"}>
                <line
                  x1={x}
                  y1={y}
                  x2={tip[0]}
                  y2={tip[1]}
                  className="stroke-current"
                  strokeWidth={1.5}
                />
                <path
                  d={`M${x - 7} ${y}H${x + 7}M${x} ${y - 7}V${y + 7}`}
                  className="stroke-current"
                  strokeWidth={on ? 2 : 1.5}
                />
                <circle
                  cx={x}
                  cy={y}
                  r={8}
                  className={cn("fill-transparent", live)}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    if (!on || !editable) {
                      e.stopPropagation();
                      onPick(o.name);
                      return;
                    }
                    start(e, { kind: "point", name: o.name, from: world(e), at: o.at });
                  }}
                />
                <circle
                  cx={tip[0]}
                  cy={tip[1]}
                  r={on ? 4 : 2.5}
                  className={cn("fill-current stroke-bg", live)}
                  strokeWidth={1}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    if (!on || !editable) {
                      e.stopPropagation();
                      onPick(o.name);
                      return;
                    }
                    start(e, { kind: "turn", name: o.name, at: o.at });
                  }}
                />
                {on ? <Tag at={[x + 10, y + 16]} text={o.name} /> : null}
              </g>
            );
          }
          const pts = o.polygon.map(s);
          const box = o.kind === "hitbox";
          return (
            <g key={`s:${o.name}`}>
              {/* biome-ignore lint/a11y/noStaticElementInteractions: drag a shape; double-click a corner takes it away */}
              <polygon
                points={pts.map((p) => p.join(",")).join(" ")}
                className={cn(
                  box ? "fill-ok/10 stroke-ok" : "fill-accent/5 stroke-accent",
                  on && (box ? "fill-ok/20" : "fill-accent/15"),
                  live,
                )}
                strokeWidth={on ? 2 : 1.25}
                strokeDasharray={box ? undefined : "5 3"}
                strokeLinejoin="round"
                onPointerDown={(e) => shapeDown(e, o)}
                onDoubleClick={(e) => {
                  if (!on || !editable) return;
                  const at = world(e);
                  const i = o.polygon.findIndex(
                    (p) => Math.hypot(p[0] - at[0], p[1] - at[1]) * z < GRAB,
                  );
                  const next = i >= 0 ? removeCorner(o.polygon, i) : null;
                  if (!next) return;
                  e.stopPropagation();
                  onChange(o.name, { polygon: next }, false);
                }}
              />
              {on && editable
                ? pts.map((p, i) => (
                    <rect
                      // biome-ignore lint/suspicious/noArrayIndexKey: corners are their index
                      key={i}
                      x={p[0] - 3.5}
                      y={p[1] - 3.5}
                      width={7}
                      height={7}
                      className={cn(
                        "pointer-events-none fill-bg",
                        box ? "stroke-ok" : "stroke-accent",
                      )}
                      strokeWidth={1.5}
                    />
                  ))
                : null}
              {on && pts[0] ? <Tag at={[pts[0][0], pts[0][1] - 8]} text={o.name} /> : null}
            </g>
          );
        })}
        {drawing && corners.length ? (
          <g className="pointer-events-none">
            <polyline
              points={[...corners, ...(cursor ? [cursor] : [])]
                .map((p) => s(p).join(","))
                .join(" ")}
              className={
                drawing.kind === "hitbox" ? "fill-ok/10 stroke-ok" : "fill-accent/5 stroke-accent"
              }
              strokeWidth={1.5}
              strokeDasharray={drawing.kind === "mask" ? "5 3" : undefined}
            />
            {corners.map((p, i) => {
              const [x, y] = s(p);
              return (
                <rect
                  // biome-ignore lint/suspicious/noArrayIndexKey: corners are their index
                  key={i}
                  x={x - 3.5}
                  y={y - 3.5}
                  width={7}
                  height={7}
                  className={cn(
                    "fill-bg",
                    i === 0 && corners.length >= 3 ? "stroke-fg" : "stroke-accent",
                  )}
                  strokeWidth={1.5}
                />
              );
            })}
          </g>
        ) : null}
      </g>
    </svg>
  );
}

/** A small name tag on the canvas. */
function Tag({ at, text }: { at: Pt; text: string }) {
  return (
    <text
      x={at[0]}
      y={at[1]}
      className="pointer-events-none fill-fg text-[11px]"
      style={{ paintOrder: "stroke" }}
      stroke="var(--color-bg)"
      strokeWidth={3}
    >
      {text.replaceAll("_", " ")}
    </text>
  );
}
