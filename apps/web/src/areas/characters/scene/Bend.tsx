import type { BodyMesh, Pt } from "@daichi/runtime/rig";
import { brushVertices, type PaintMode, paintWeights } from "@daichi/runtime/tools/anim";
import { useMemo, useRef, useState } from "react";
import { Button, NumberField, Popover, Segmented, SliderField } from "@/kit";
import { cn } from "@/lib/utils";
import {
  addPoint,
  movePoints,
  nearestPoint,
  pointCount,
  pointOf,
  pointsIn,
  removePoints,
  triangleWeight,
} from "./meshEdits";

/** What the Bend tool works on: the mesh's points, or how much each joint pulls on them. */
export type BendView = "points" | "weights";

export interface WeightBrush {
  mode: PaintMode;
  /** Canvas pixels across. */
  size: number;
  /** 1–100 per dab. */
  strength: number;
}

/** Outline from picture: 1–10 fewer or more points, and pixels grown around the picture. */
export interface OutlineSettings {
  detail: number;
  padding: number;
}

/** How near (screen pixels) a press must be to a point to hold it. */
const GRAB = 9;

/**
 * The picked layer's mesh over its picture, in canvas pixels (drawn the same size at any zoom).
 * Points: click to add a point (inside, or by the outline to grow it), drag points to move them,
 * drag on empty canvas to pick a box of them, double-click one to take it away. Weights: the
 * picked joint's pull shows as shading; drag to paint it on (Add, Remove, Smooth; Alt swaps Add
 * and Remove).
 */
export function BendOverlay({
  mesh,
  zoom,
  world,
  view,
  picked,
  onPick,
  onMesh,
  joint,
  brush,
}: {
  mesh: BodyMesh;
  zoom: number;
  world: (e: { clientX: number; clientY: number }) => Pt;
  view: BendView;
  picked: readonly number[];
  onPick: (points: number[]) => void;
  /** A new mesh; `local`: a drag still going (one undo step when it ends). */
  onMesh: (next: BodyMesh, local: boolean) => void;
  /** The joint whose pull is painted. */
  joint: string | null;
  brush: WeightBrush;
}) {
  const z = zoom || 1;
  const s = (p: Pt): Pt => [p[0] * z, p[1] * z];
  const latest = useRef(mesh);
  latest.current = mesh;
  const drag = useRef<
    | { kind: "points"; from: Pt; base: BodyMesh; ids: number[]; moved: boolean }
    | { kind: "box"; from: Pt; add: boolean; moved: boolean }
    | { kind: "paint"; painted: boolean; mode: PaintMode }
    | null
  >(null);
  const [box, setBox] = useState<{ from: Pt; to: Pt } | null>(null);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [hover, setHover] = useState(-1);
  const on = useMemo(() => new Set(picked), [picked]);

  const edges = useMemo(() => {
    const seen = new Set<string>();
    const out: [number, number][] = [];
    const t = mesh.triangles;
    for (let i = 0; i + 2 < t.length; i += 3)
      for (const [a, b] of [
        [t[i], t[i + 1]],
        [t[i + 1], t[i + 2]],
        [t[i + 2], t[i]],
      ] as [number, number][]) {
        const k = a < b ? `${a}-${b}` : `${b}-${a}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push([a, b]);
      }
    return out;
  }, [mesh.triangles]);

  const radius = brush.size / 2;
  const dab = (at: Pt, mode: PaintMode) => {
    if (!joint) return false;
    const r = paintWeights(latest.current, joint, {
      at,
      radius,
      strength: brush.strength / 100,
      mode,
    });
    if (!r.changed) return false;
    latest.current = r.mesh;
    onMesh(r.mesh, true);
    return true;
  };
  const swapped = (alt: boolean): PaintMode =>
    !alt || brush.mode === "smooth" ? brush.mode : brush.mode === "add" ? "remove" : "add";

  /** Many points close together on screen: smaller dots so the picture still shows. */
  const dense = pointCount(mesh) > 200 && z < 1.5;
  const hull = Array.from({ length: mesh.hull }, (_, i) => s(pointOf(mesh, i)));
  const touched =
    view === "weights" && cursor ? new Set(brushVertices(mesh, cursor, radius)) : null;

  return (
    <svg
      className={cn(
        "absolute inset-0 size-full overflow-visible",
        view === "weights" ? "cursor-none" : hover >= 0 ? "cursor-grab" : "cursor-crosshair",
      )}
      role="img"
      aria-label={
        view === "points"
          ? "Mesh: click to add a point, drag points to move them, double-click one to remove it"
          : "Weights: drag to paint the picked joint's pull"
      }
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const at = world(e);
        if (view === "weights") {
          const mode = swapped(e.altKey);
          drag.current = { kind: "paint", painted: dab(at, mode), mode };
          return;
        }
        const hit = nearestPoint(mesh, at, GRAB / z);
        if (hit >= 0) {
          let ids = [...picked];
          if (e.shiftKey) ids = on.has(hit) ? ids.filter((i) => i !== hit) : [...ids, hit];
          else if (!on.has(hit)) ids = [hit];
          onPick(ids);
          drag.current = { kind: "points", from: at, base: mesh, ids, moved: false };
        } else drag.current = { kind: "box", from: at, add: e.shiftKey, moved: false };
      }}
      onPointerMove={(e) => {
        const at = world(e);
        const d = drag.current;
        if (view === "weights") setCursor(at);
        else if (!d) setHover(nearestPoint(mesh, at, GRAB / z));
        if (!d) return;
        if (d.kind === "paint") {
          if (dab(at, d.mode)) d.painted = true;
          return;
        }
        const by: Pt = [at[0] - d.from[0], at[1] - d.from[1]];
        if (!d.moved && Math.hypot(by[0], by[1]) * z < 3) return;
        d.moved = true;
        if (d.kind === "points") onMesh(movePoints(d.base, d.ids, by), true);
        else setBox({ from: d.from, to: at });
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        setBox(null);
        if (!d) return;
        if (d.kind === "paint") {
          if (d.painted) onMesh(latest.current, false);
          return;
        }
        const at = world(e);
        if (d.kind === "points") {
          if (d.moved)
            onMesh(movePoints(d.base, d.ids, [at[0] - d.from[0], at[1] - d.from[1]]), false);
          return;
        }
        if (d.moved) {
          const inBox = pointsIn(mesh, d.from, at);
          onPick(d.add ? [...new Set([...picked, ...inBox])] : inBox);
          return;
        }
        // A click: a new point (inside, or by the outline), else the points let go.
        const next = addPoint(mesh, at, 24 / z);
        if (next) {
          onMesh(next, false);
          const added = findAdded(mesh, next, at);
          onPick(added >= 0 ? [added] : []);
        } else onPick([]);
      }}
      onDoubleClick={(e) => {
        if (view !== "points") return;
        const hit = nearestPoint(mesh, world(e), GRAB / z);
        if (hit < 0) return;
        const next = removePoints(mesh, [hit]);
        if (next) {
          onMesh(next, false);
          onPick([]);
        }
      }}
      onPointerLeave={() => {
        setCursor(null);
        setHover(-1);
      }}
    >
      <g className="pointer-events-none" transform={`scale(${1 / z})`}>
        {view === "weights" && joint
          ? Array.from({ length: mesh.triangles.length / 3 }, (_, t) => {
              const w = triangleWeight(mesh, t, joint);
              if (w < 0.01) return null;
              const [a, b, c] = [0, 1, 2].map((k) =>
                s(pointOf(mesh, mesh.triangles[t * 3 + k] ?? 0)),
              );
              return (
                <polygon
                  // biome-ignore lint/suspicious/noArrayIndexKey: triangles have no names
                  key={t}
                  points={`${a?.join(",")} ${b?.join(",")} ${c?.join(",")}`}
                  className="fill-accent"
                  fillOpacity={0.12 + w * 0.6}
                />
              );
            })
          : null}
        {edges.map(([a, b]) => {
          const p = s(pointOf(mesh, a));
          const q = s(pointOf(mesh, b));
          return (
            <line
              key={`${a}-${b}`}
              x1={p[0]}
              y1={p[1]}
              x2={q[0]}
              y2={q[1]}
              className="stroke-fg/35"
              strokeWidth={1}
            />
          );
        })}
        <polygon
          points={hull.map((p) => p.join(",")).join(" ")}
          className="fill-none stroke-fg/80"
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        {view === "points"
          ? Array.from({ length: pointCount(mesh) }, (_, i) => {
              const p = s(pointOf(mesh, i));
              const picked = on.has(i);
              return (
                <circle
                  // biome-ignore lint/suspicious/noArrayIndexKey: points are their index
                  key={i}
                  cx={p[0]}
                  cy={p[1]}
                  r={picked || i === hover ? 4.5 : dense ? 2 : 3.5}
                  className={
                    picked
                      ? "fill-accent stroke-fg"
                      : i < mesh.hull
                        ? "fill-fg stroke-bg"
                        : "fill-bg stroke-fg"
                  }
                  strokeWidth={dense && !picked ? 1 : 1.5}
                />
              );
            })
          : touched
            ? [...touched].map((i) => {
                const p = s(pointOf(mesh, i));
                return <circle key={i} cx={p[0]} cy={p[1]} r={2} className="fill-fg" />;
              })
            : null}
        {view === "weights" && cursor ? (
          <circle
            cx={cursor[0] * z}
            cy={cursor[1] * z}
            r={radius * z}
            className="fill-none stroke-fg"
            strokeWidth={1}
            style={{ paintOrder: "stroke" }}
          />
        ) : null}
        {box ? (
          <rect
            x={Math.min(box.from[0], box.to[0]) * z}
            y={Math.min(box.from[1], box.to[1]) * z}
            width={Math.abs(box.to[0] - box.from[0]) * z}
            height={Math.abs(box.to[1] - box.from[1]) * z}
            className="fill-accent/10 stroke-accent"
            strokeWidth={1}
          />
        ) : null}
      </g>
    </svg>
  );
}

/** The index of the point a click added (outline points shift the ones after them). */
function findAdded(before: BodyMesh, after: BodyMesh, at: Pt): number {
  if (after.hull > before.hull) return nearestPoint(after, at, 1e9);
  return pointCount(after) - 1;
}

/**
 * The bar over the canvas while the Bend tool is on: Points (with Outline from picture and Add
 * points where it bends) or Weights and the weight brush (the joint to paint is picked in the
 * layer's Bend section, right).
 */
export function BendBar({
  view,
  onView,
  brush,
  onBrush,
  picked,
  onRemove,
  outline,
  onOutline,
  onOutlineEnd,
  onFill,
}: {
  view: BendView;
  onView: (v: BendView) => void;
  brush: WeightBrush;
  onBrush: (change: Partial<WeightBrush>) => void;
  /** How many points are picked. */
  picked: number;
  onRemove: () => void;
  outline: OutlineSettings;
  /** Traces the picture with these settings and shows the new outline (not kept yet). */
  onOutline: (settings: OutlineSettings) => void;
  /** The outline box closed: keeps what it shows, as one undo step. */
  onOutlineEnd: () => void;
  /** Adds inside points along the bones it bends with. */
  onFill: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden px-1">
      <Segmented
        size="sm"
        label="Bend"
        value={view}
        onChange={onView}
        options={[
          { value: "points", label: "Points" },
          { value: "weights", label: "Weights" },
        ]}
      />
      <span className="mx-0.5 h-4 w-px shrink-0 bg-line" />
      {view === "points" ? (
        <>
          <span className="truncate px-1 text-xs text-faint">
            {picked
              ? `${picked === 1 ? "1 point" : `${picked} points`} · Delete removes`
              : "Click adds · drag moves · double-click removes"}
          </span>
          {picked ? (
            <Button size="sm" variant="ghost" className="shrink-0" onClick={onRemove}>
              Remove
            </Button>
          ) : null}
          <span className="ml-auto" />
          <Popover
            align="end"
            className="grid w-60 gap-2"
            onOpenChange={(open) => (open ? onOutline(outline) : onOutlineEnd())}
            trigger={
              <Button
                size="sm"
                variant="ghost"
                className="shrink-0"
                title="Trace the outline from the picture's edge (inside points stay)"
              >
                Outline from picture
              </Button>
            }
          >
            <SliderField
              label="Detail"
              min={1}
              max={10}
              value={outline.detail}
              onCommit={(detail) => onOutline({ ...outline, detail })}
            />
            <SliderField
              label="Padding"
              suffix="px"
              min={0}
              max={40}
              value={outline.padding}
              onCommit={(padding) => onOutline({ ...outline, padding })}
            />
          </Popover>
          <Button
            size="sm"
            variant="ghost"
            className="shrink-0"
            title="Add inside points along the joints it bends with, so it bends smoothly (painted pull stays)"
            onClick={onFill}
          >
            Add points where it bends
          </Button>
        </>
      ) : (
        <>
          <Segmented
            size="sm"
            label="Brush"
            value={brush.mode}
            onChange={(mode) => onBrush({ mode })}
            options={[
              { value: "add", label: "Add" },
              { value: "remove", label: "Remove" },
              { value: "smooth", label: "Smooth" },
            ]}
          />
          <span className="w-20 shrink-0" title="Brush size: [ and ] change it">
            <NumberField
              label="Size"
              min={4}
              max={600}
              value={brush.size}
              onCommit={(size) => onBrush({ size })}
            />
          </span>
          <span className="w-24 shrink-0" title="How much each dab changes">
            <NumberField
              label="Strength"
              suffix="%"
              min={1}
              max={100}
              value={brush.strength}
              onCommit={(strength) => onBrush({ strength })}
            />
          </span>
        </>
      )}
    </div>
  );
}
