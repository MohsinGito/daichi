import {
  type BuiltBody,
  drawList,
  hitBoxes,
  type Pt,
  polygonContains,
  type ResolveRegion,
  type Rig,
} from "@daichi/runtime/rig";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { StageApi } from "../rig/RigStage";
import { grabbed, grabWeights, meshNow } from "./bendBrush";
import { inTriangles } from "./JointGizmo";

/**
 * Animate's Bend tool on the stage: the picked layer's mesh (or hit box) as posed on this frame,
 * and a soft grab brush. A drag bends the picture or the hit box at this frame (a bend key); a
 * click on another picture with a mesh, or a hit box, picks it.
 */
export function BendGizmo({
  api,
  rig,
  built,
  resolve,
  piece,
  offsets,
  radius,
  onPick,
  onBend,
}: {
  api: StageApi;
  rig: Rig;
  built: BuiltBody;
  resolve: ResolveRegion;
  /** The picked layer (null: none yet). */
  piece: string | null;
  /** Its bend at this frame (canvas offsets per point), before this drag. */
  offsets: () => readonly number[];
  /** Brush reach, screen px. */
  radius: number;
  onPick: (piece: string) => void;
  /** New offsets for this frame: `local` while dragging, then once more when let go. */
  onBend: (offsets: number[], local: boolean) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [at, setAt] = useState<Pt | null>(null);
  const grab = useRef<{
    from: Pt;
    weights: Float64Array;
    turn: Float64Array;
    start: readonly number[];
    last: number[] | null;
  } | null>(null);
  /** The mesh's points on screen. */
  const onScreen = (m: { count: number; points: ArrayLike<number> } | null) => {
    const out = new Float64Array((m?.count ?? 0) * 2);
    for (let v = 0; v < (m?.count ?? 0); v++) {
      const [x, y] = api.toScreen([m?.points[v * 2] ?? 0, m?.points[v * 2 + 1] ?? 0]);
      out[v * 2] = x;
      out[v * 2 + 1] = y;
    }
    return out;
  };
  const mesh = piece ? meshNow(rig, built, piece) : null;
  const shown = onScreen(mesh);
  const near = mesh && at ? grabWeights(shown, at, radius) : null;
  const screen = (e: React.PointerEvent): Pt => {
    const r = svg.current?.getBoundingClientRect();
    return [e.clientX - (r?.left ?? 0), e.clientY - (r?.top ?? 0)];
  };
  /** The hit box under a point, else the topmost picture with a mesh there. */
  const meshAt = (p: Pt): string | null => {
    const [x, y] = api.toRig(p[0], p[1]);
    const box = hitBoxes(rig).find((h) => polygonContains(h.polygon, x, y));
    if (box) return box.name;
    const list = drawList(rig, resolve);
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      if (c?.kind !== "draw" || !inTriangles(c.positions, c.triangles, x, y)) continue;
      const name = rig.data.pieces[c.piece]?.name;
      if (name && meshNow(rig, built, name)) return name;
    }
    return null;
  };
  const p = (v: number): Pt => [shown[v * 2] ?? 0, shown[v * 2 + 1] ?? 0];
  const edges = mesh
    ? Array.from({ length: mesh.triangles.length / 3 }, (_, t) => {
        const [a, b, c] = [0, 1, 2].map((k) => p(mesh.triangles[t * 3 + k] ?? 0));
        return `M${a?.[0]} ${a?.[1]}L${b?.[0]} ${b?.[1]}L${c?.[0]} ${c?.[1]}Z`;
      }).join("")
    : "";
  const outline = mesh
    ? `${Array.from({ length: mesh.hull }, (_, v) => `${v ? "L" : "M"}${p(v)[0]} ${p(v)[1]}`).join("")}Z`
    : "";
  const dense = (mesh?.count ?? 0) > 300;

  return (
    <svg
      ref={svg}
      className={cn("absolute inset-0 h-full w-full", mesh ? "cursor-crosshair" : "cursor-pointer")}
      role="img"
      aria-label="Bend a picture"
      onPointerDown={(e) => {
        if (e.button !== 0 || e.altKey) return;
        const here = screen(e);
        // As posed now (while playing the drawn mesh lags behind the motion).
        const now = piece ? meshNow(rig, built, piece) : null;
        const weights = now ? grabWeights(onScreen(now), here, radius) : null;
        if (now && weights?.some((w) => w > 0)) {
          grab.current = {
            from: api.toRig(here[0], here[1]),
            weights,
            turn: now.turn,
            start: offsets(),
            last: null,
          };
        } else {
          const hit = meshAt(here);
          if (!hit) return;
          onPick(hit);
        }
        e.stopPropagation();
        (e.target as Element).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const here = screen(e);
        setAt(here);
        const g = grab.current;
        if (!g || e.buttons !== 1) return;
        const to = api.toRig(here[0], here[1]);
        g.last = grabbed(g.start, g.weights, g.turn, [to[0] - g.from[0], to[1] - g.from[1]]);
        onBend(g.last, true);
      }}
      onPointerUp={() => {
        const g = grab.current;
        grab.current = null;
        if (g?.last) onBend(g.last, false);
      }}
      onPointerLeave={() => setAt(null)}
    >
      {mesh ? (
        <>
          <path d={edges} className="fill-none stroke-accent/15" strokeWidth={1} />
          <path d={outline} className="fill-none stroke-accent" strokeWidth={1.5} />
          {Array.from({ length: mesh.count }, (_, v) => {
            const w = near?.[v] ?? 0;
            return (
              <circle
                // biome-ignore lint/suspicious/noArrayIndexKey: points are rebuilt every pose
                key={v}
                cx={p(v)[0]}
                cy={p(v)[1]}
                r={w > 0 ? 2.5 : dense ? 1.2 : 2}
                className={w > 0 ? "fill-fg" : "fill-accent"}
                opacity={w > 0 ? 0.4 + 0.6 * w : 0.7}
              />
            );
          })}
          {at ? (
            <circle
              cx={at[0]}
              cy={at[1]}
              r={radius}
              className="pointer-events-none fill-none stroke-fg/60"
              strokeWidth={1}
              strokeDasharray="4 3"
            />
          ) : null}
        </>
      ) : null}
    </svg>
  );
}
