import { drawList, type Pt, type ResolveRegion, type Rig, wrapDeg } from "@mosim/runtime/rig";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { partName } from "../animate/words";
import { arrowHead, boneShape, toSegment, unit } from "../rig/gizmo";
import type { StageApi } from "../rig/RigStage";
import type { KeyedChannel } from "./keying";

export type JointTool = "rotate" | "move" | "scale" | "shear";
/** Which way Move's arrows point: the part's own axes, its parent's, or the screen's. */
export type Axes = "local" | "parent" | "world";

type Values = Record<KeyedChannel, number>;
/** A part's wanted local values. */
export type JointEdit = { joint: string; want: Partial<Values> };

/** Which handle a drag holds: the whole part, or one axis of it. */
type Axis = "both" | "x" | "y";

/** How near (CSS px) a click must be to a bone line to pick it (the art picks too). */
const PICK = 10;
/** How near (CSS px) a click must be to an axis handle to hold it. */
const GRAB = 11;
/** How far (CSS px) a press travels before it is a drag (a click never keys anything). */
const DRAG = 3;
/** Shift snaps turns and shears to this many degrees. */
const SNAP = 15;
/** Pixels of drag that double a part's size. */
const SCALE_PX = 120;

const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const DEG = 180 / Math.PI;

/** A joint's world matrix (a b c d), identity for the rig itself (-1). */
function matrix(rig: Rig, j: number): [number, number, number, number] {
  if (j < 0) return [1, 0, 0, 1];
  const o = j * 6;
  const w = rig.world;
  return [w[o] ?? 1, w[o + 1] ?? 0, w[o + 2] ?? 0, w[o + 3] ?? 1];
}

/** A rig-space direction along a joint's x or y axis (the rig's own for -1). */
function axisDir(rig: Rig, j: number, ax: "x" | "y"): Pt {
  const [a, b, c, d] = matrix(rig, j);
  const v: Pt = ax === "x" ? [a, c] : [b, d];
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}

/** A rig-space vector in a joint's own space (its parent's for x and y). */
function intoSpace(rig: Rig, j: number, v: Pt): Pt {
  const [a, b, c, d] = matrix(rig, j);
  const det = a * d - b * c || 1;
  return [(d * v[0] - b * v[1]) / det, (-c * v[0] + a * v[1]) / det];
}

/** Whether (x, y) is inside any of a draw item's triangles. */
export function inTriangles(pos: ArrayLike<number>, tris: ArrayLike<number>, x: number, y: number) {
  const at = (n: number): Pt => [pos[n * 2] ?? 0, pos[n * 2 + 1] ?? 0];
  const side = (a: Pt, b: Pt) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
  for (let t = 0; t + 2 < tris.length; t += 3) {
    const a = at(tris[t] ?? 0);
    const b = at(tris[t + 1] ?? 0);
    const c = at(tris[t + 2] ?? 0);
    const s = [side(a, b), side(b, c), side(c, a)];
    if (!(s.some((v) => v < 0) && s.some((v) => v > 0))) return true;
  }
  return false;
}

/** The outline of each picture a joint draws (rig space): a picture's corners, a mesh's hull. */
function artOutlines(rig: Rig, resolve: ResolveRegion, joints: Set<number>): Float32Array[] {
  if (!joints.size) return [];
  const out: Float32Array[] = [];
  const list = drawList(rig, resolve, {
    skip: (piece) => !joints.has(rig.data.pieces[piece]?.joint ?? -1),
  });
  for (const c of list) {
    if (c.kind !== "draw") continue;
    const look = rig.lookOf(c.piece);
    out.push(look?.type === "mesh" ? c.positions.subarray(0, look.hull * 2) : c.positions);
  }
  return out;
}

/**
 * What an arrow key asks of the picked parts (`dx`, `dy`: -1, 0 or 1; up is +1): Turn turns by a
 * degree, Size grows by a hundredth, Shear leans by a degree, anything else moves a pixel along
 * the screen. `big` (Shift) is ten times as much.
 */
export function nudgeEdits(
  rig: Rig,
  names: string[],
  valuesOf: (joint: string) => Values | null,
  tool: string,
  dx: number,
  dy: number,
  big: boolean,
): JointEdit[] {
  const k = big ? 10 : 1;
  const by = (dx || dy) * k;
  return names.flatMap((name): JointEdit[] => {
    const v = valuesOf(name);
    const i = rig.data.joints.findIndex((j) => j.name === name);
    if (!v || i < 0) return [];
    if (tool === "rotate")
      return [{ joint: name, want: { rotate: r1(v.rotate - dx * k + dy * k) } }];
    if (tool === "scale")
      return [
        { joint: name, want: { scaleX: r3(v.scaleX + by / 100), scaleY: r3(v.scaleY + by / 100) } },
      ];
    if (tool === "shear") return [{ joint: name, want: { shearX: r1(v.shearX + by) } }];
    const [lx, ly] = intoSpace(rig, rig.data.joints[i]?.parent ?? -1, [dx * k, dy * k]);
    return [{ joint: name, want: { x: r1(v.x + lx), y: r1(v.y + ly) } }];
  });
}

/**
 * Pick parts on the stage and turn, move, size or shear them (doc 19, Animate), the way a skeletal
 * editor does. Click a part's picture or bone to pick it; with nothing picked, press and drag
 * changes it in one go. Shift-click adds parts. With parts picked, a drag anywhere changes them
 * (it never picks another part under the pointer), and a plain click picks the part there, or lets
 * go on empty stage. Turn follows the pointer around the joint (Shift: 15° steps); Move slides
 * along the chosen axes (an arrow holds one; Shift holds the main one); Size grows with drag
 * distance; Shear leans one axis. A number by the pointer says how much. Each drag reports the
 * parts' wanted local values; the workspace keys them at the frame on screen. Mod-drag on empty
 * stage draws a box that picks the joints in it (Shift too: adds them). Hidden joints aren't
 * drawn and locked ones can't be picked.
 */
export function JointGizmo({
  api,
  rig,
  resolve,
  tool,
  axes,
  bones = true,
  selected,
  valuesOf,
  onPick,
  onEdit,
  hidden,
  locked,
}: {
  api: StageApi;
  rig: Rig;
  resolve: ResolveRegion;
  tool: JointTool;
  axes: Axes;
  /** Draw every bone; off, only the picked parts and the one under the pointer show. */
  bones?: boolean;
  /** The picked joints' names; the first one leads (handles, numbers). */
  selected: string[];
  /** A joint's local values at this frame. */
  valuesOf: (joint: string) => Values | null;
  onPick: (names: string[]) => void;
  /** Wanted values; `local` while dragging (the drag's end is the undo step). */
  onEdit: (edits: JointEdit[], local: boolean) => void;
  hidden?: ReadonlySet<string>;
  locked?: ReadonlySet<string>;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{
    start: Pt;
    moved: boolean;
    parts: { name: string; index: number; parent: number; from: Values }[];
    origin: Pt;
    axis: Axis;
    /** What a plain click (no drag) picks: another part, nothing, or (undefined) no change. */
    click: string[] | undefined;
    angle: number;
    turned: number;
    last: JointEdit[];
  } | null>(null);
  const [hover, setHover] = useState(-1);
  /** A box being dragged to pick joints (stage pixels), and the picks it adds to. */
  const [box, setBox] = useState<{ from: Pt; to: Pt; base: string[] } | null>(null);
  const [live, setLive] = useState<{ p: Pt; text: string; turned: number } | null>(null);
  const joints = rig.data.joints;
  /** A joint that shows and can be picked. */
  const pickable = (i: number) =>
    Boolean(rig.active[i]) &&
    !locked?.has(joints[i]?.name ?? "") &&
    !hidden?.has(joints[i]?.name ?? "");
  const index = (name: string) => joints.findIndex((j) => j.name === name);
  const picked = selected.map(index).filter((i) => i >= 0 && rig.active[i]);
  const lead = picked[0] ?? null;

  const screen = (e: React.PointerEvent): Pt => {
    const r = svg.current?.getBoundingClientRect();
    return [e.clientX - (r?.left ?? 0), e.clientY - (r?.top ?? 0)];
  };
  /** The part under a point: a bone line first, then the topmost picture. */
  const pickAt = (p: Pt): { joint: number; bone: boolean } => {
    let best = -1;
    let dist = PICK;
    joints.forEach((_, i) => {
      if (!pickable(i)) return;
      const d = toSegment(p, api.toScreen(rig.origin(i)), api.toScreen(rig.tip(i)));
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    if (best >= 0) return { joint: best, bone: true };
    const [x, y] = api.toRig(p[0], p[1]);
    const list = drawList(rig, resolve);
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      if (c?.kind !== "draw" || !inTriangles(c.positions, c.triangles, x, y)) continue;
      const j = rig.data.pieces[c.piece]?.joint ?? -1;
      if (j >= 0 && pickable(j)) return { joint: j, bone: false };
    }
    return { joint: -1, bone: false };
  };

  const o = lead !== null ? api.toScreen(rig.origin(lead)) : null;
  const t = lead !== null ? api.toScreen(rig.tip(lead)) : null;
  const ring = o && t ? Math.max(44, Math.min(110, Math.hypot(t[0] - o[0], t[1] - o[1]) * 0.6)) : 0;
  // Move's arrows follow the chosen axes; Size and Shear always use the part's own.
  const space =
    lead === null
      ? -1
      : tool === "move"
        ? axes === "world"
          ? -1
          : axes === "parent"
            ? (joints[lead]?.parent ?? -1)
            : lead
        : lead;
  /** An axis on screen: a unit direction from the lead joint. */
  const screenDir = (ax: "x" | "y"): Pt | null => {
    if (!o || lead === null) return null;
    const d = axisDir(rig, space, ax);
    const base = rig.origin(lead);
    return unit(o, api.toScreen([base[0] + d[0] * 10, base[1] + d[1] * 10]));
  };
  const axisEnd = (ax: "x" | "y"): Pt | null => {
    if (tool === "rotate" || !o) return null;
    const u = screenDir(ax);
    if (!u) return null;
    const len = Math.max(44, ring);
    return [o[0] + u[0] * len, o[1] + u[1] * len];
  };
  const hx = axisEnd("x");
  const hy = axisEnd("y");
  const grabbed = (p: Pt): Axis => {
    if (hx && Math.hypot(p[0] - hx[0], p[1] - hx[1]) < GRAB) return "x";
    if (hy && Math.hypot(p[0] - hy[0], p[1] - hy[1]) < GRAB) return "y";
    return "both";
  };

  /** What the drag asks of each part, and the number shown by the pointer. */
  const want = (p: Pt, shift: boolean): { edits: JointEdit[]; text: string } => {
    const d = drag.current;
    if (!d) return { edits: [], text: "" };
    const at = api.toRig(p[0], p[1]);
    const from = api.toRig(d.start[0], d.start[1]);
    if (tool === "rotate" || tool === "shear") {
      const a = Math.atan2(at[1] - d.origin[1], at[0] - d.origin[0]) * DEG;
      d.turned += wrapDeg(a - d.angle);
      d.angle = a;
      const turn = shift ? Math.round(d.turned / SNAP) * SNAP : d.turned;
      const ch: KeyedChannel = tool === "rotate" ? "rotate" : d.axis === "y" ? "shearY" : "shearX";
      const edits = d.parts.map((q) => {
        // A mirrored parent turns its children the other way.
        const [a1, b1, c1, d1] = matrix(rig, q.parent);
        const sign = tool === "rotate" && a1 * d1 - b1 * c1 < 0 ? -1 : 1;
        return { joint: q.name, want: { [ch]: r1(q.from[ch] + sign * turn) } };
      });
      return { edits, text: `${turn >= 0 ? "+" : ""}${turn.toFixed(1)}°` };
    }
    if (tool === "move") {
      let w: Pt = [at[0] - from[0], at[1] - from[1]];
      const along = (ax: "x" | "y"): Pt => {
        const u = axisDir(rig, space, ax);
        const k = w[0] * u[0] + w[1] * u[1];
        return [u[0] * k, u[1] * k];
      };
      if (d.axis !== "both") w = along(d.axis);
      else if (shift) {
        const x = along("x");
        const y = along("y");
        w = Math.hypot(...x) >= Math.hypot(...y) ? x : y;
      }
      const edits = d.parts.map((q) => {
        const [lx, ly] = intoSpace(rig, q.parent, w);
        const out: Partial<Values> = {};
        if (Math.abs(lx) > 1e-6 || d.axis === "both") out.x = r1(q.from.x + lx);
        if (Math.abs(ly) > 1e-6 || d.axis === "both") out.y = r1(q.from.y + ly);
        return { joint: q.name, want: out };
      });
      const first = edits[0]?.want;
      const lead0 = d.parts[0]?.from;
      return {
        edits,
        text: `x ${r1(first?.x ?? lead0?.x ?? 0)}  y ${r1(first?.y ?? lead0?.y ?? 0)}`,
      };
    }
    // Size: drag distance along the held axis (or away from the joint) grows it steadily.
    const os = o ?? d.start;
    const away = unit(os, d.start);
    const u =
      d.axis === "both"
        ? Math.hypot(d.start[0] - os[0], d.start[1] - os[1]) > 24
          ? away
          : (screenDir("x") ?? [1, 0])
        : (screenDir(d.axis) ?? [1, 0]);
    const k = Math.max(
      0.05,
      1 + ((p[0] - d.start[0]) * u[0] + (p[1] - d.start[1]) * u[1]) / SCALE_PX,
    );
    const edits = d.parts.map((q) => {
      const out: Partial<Values> = {};
      if (d.axis !== "y") out.scaleX = r3(q.from.scaleX * k);
      if (d.axis !== "x") out.scaleY = r3(q.from.scaleY * k);
      return { joint: q.name, want: out };
    });
    const f = d.parts[0]?.from;
    const e = edits[0]?.want;
    return {
      edits,
      text: `${(e?.scaleX ?? f?.scaleX ?? 1).toFixed(2)} × ${(e?.scaleY ?? f?.scaleY ?? 1).toFixed(2)}`,
    };
  };

  const startDrag = (p: Pt, names: string[], axis: Axis, click?: string[]) => {
    const parts = names.flatMap((name) => {
      const i = index(name);
      const from = valuesOf(name);
      return i >= 0 && from ? [{ name, index: i, parent: joints[i]?.parent ?? -1, from }] : [];
    });
    const first = parts[0];
    if (!first) return false;
    const origin = rig.origin(first.index);
    const at = api.toRig(p[0], p[1]);
    drag.current = {
      start: p,
      moved: false,
      parts,
      origin,
      axis,
      click,
      angle: Math.atan2(at[1] - origin[1], at[0] - origin[0]) * DEG,
      turned: 0,
      last: [],
    };
    return true;
  };

  const outlines = (set: number[]) => artOutlines(rig, resolve, new Set(set));
  const shapePoints = (poly: ArrayLike<number>) => {
    const pts: string[] = [];
    for (let k = 0; k + 1 < poly.length; k += 2) {
      const [x, y] = api.toScreen([poly[k] ?? 0, poly[k + 1] ?? 0]);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(" ");
  };
  const hovering = hover >= 0 && !picked.includes(hover) && !drag.current;
  const wedge = (() => {
    if (!o || !live || tool !== "rotate" || Math.abs(live.turned) < 0.1) return null;
    const p = drag.current?.start;
    if (!p) return null;
    const a0 = Math.atan2(p[1] - o[1], p[0] - o[0]);
    // Screen y points down: a turn the rig calls positive goes the other way here.
    const a1 = a0 - live.turned / DEG;
    const s: Pt = [o[0] + Math.cos(a0) * ring, o[1] + Math.sin(a0) * ring];
    const e: Pt = [o[0] + Math.cos(a1) * ring, o[1] + Math.sin(a1) * ring];
    const large = Math.abs(live.turned) % 360 > 180 ? 1 : 0;
    const sweep = live.turned > 0 ? 0 : 1;
    return `M${o[0]} ${o[1]}L${s[0]} ${s[1]}A${ring} ${ring} 0 ${large} ${sweep} ${e[0]} ${e[1]}Z`;
  })();

  return (
    <svg
      ref={svg}
      className={cn(
        "absolute inset-0 h-full w-full",
        drag.current?.moved
          ? "cursor-grabbing"
          : hovering
            ? "cursor-pointer"
            : picked.length
              ? "cursor-grab"
              : "cursor-crosshair",
      )}
      role="img"
      aria-label="Pick a part"
      onPointerDown={(e) => {
        if (e.button !== 0 || e.altKey) return;
        const p = screen(e);
        const axis = picked.length ? grabbed(p) : "both";
        let names = selected;
        let click: string[] | undefined;
        if (axis === "both") {
          const hit = pickAt(p).joint;
          const name = hit >= 0 ? (joints[hit]?.name ?? null) : null;
          if (!name && (e.metaKey || e.ctrlKey)) {
            setBox({ from: p, to: p, base: e.shiftKey ? selected : [] });
            e.stopPropagation();
            (e.target as Element).setPointerCapture(e.pointerId);
            return;
          }
          if (name && (e.shiftKey || e.metaKey || e.ctrlKey)) {
            onPick(
              selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name],
            );
            return;
          }
          if (!picked.length) {
            // Nothing picked yet: press on a part picks it and a drag changes it right away.
            if (!name) return;
            names = [name];
            onPick(names);
          } else if (!name || !selected.includes(name)) {
            // With parts picked, a drag changes them; only a plain click picks what is here.
            click = name ? [name] : [];
          }
        }
        if (!startDrag(p, names, axis, click)) return;
        e.stopPropagation();
        (e.target as Element).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        const p = screen(e);
        if (box) {
          setBox({ ...box, to: p });
          return;
        }
        if (!d) {
          const h = pickAt(p).joint;
          if (h !== hover) setHover(h);
          return;
        }
        if (e.buttons !== 1) return;
        if (!d.moved && Math.hypot(p[0] - d.start[0], p[1] - d.start[1]) < DRAG) return;
        d.moved = true;
        const { edits, text } = want(p, e.shiftKey);
        d.last = edits;
        const turned = e.shiftKey ? Math.round(d.turned / SNAP) * SNAP : d.turned;
        setLive({ p, text, turned });
        onEdit(edits, true);
      }}
      onPointerLeave={() => setHover(-1)}
      onPointerUp={() => {
        if (box) {
          const x0 = Math.min(box.from[0], box.to[0]);
          const x1 = Math.max(box.from[0], box.to[0]);
          const y0 = Math.min(box.from[1], box.to[1]);
          const y1 = Math.max(box.from[1], box.to[1]);
          const inside = joints.flatMap((j, i) => {
            if (!pickable(i)) return [];
            const [x, y] = api.toScreen(rig.origin(i));
            return x >= x0 && x <= x1 && y >= y0 && y <= y1 ? [j.name] : [];
          });
          setBox(null);
          onPick([...new Set([...box.base, ...inside])]);
          return;
        }
        const d = drag.current;
        drag.current = null;
        setLive(null);
        if (!d) return;
        if (d.moved && d.last.length) onEdit(d.last, false);
        else if (!d.moved && d.click) onPick(d.click);
      }}
    >
      <g className="pointer-events-none">
        {/* The picked parts' pictures, outlined; the hovered one's dashed. */}
        {outlines(picked).map((poly, i) => (
          <polygon
            // biome-ignore lint/suspicious/noArrayIndexKey: outlines are rebuilt every pose
            key={`p${i}`}
            points={shapePoints(poly)}
            className="fill-bone-picked/5 stroke-bone-picked/70"
            strokeWidth={1}
            strokeLinejoin="round"
          />
        ))}
        {hovering
          ? outlines([hover]).map((poly, i) => (
              <polygon
                // biome-ignore lint/suspicious/noArrayIndexKey: outlines are rebuilt every pose
                key={`h${i}`}
                points={shapePoints(poly)}
                className="fill-bone/5 stroke-bone"
                strokeWidth={1}
                strokeDasharray="4 3"
                strokeLinejoin="round"
              />
            ))
          : null}
        {/* Every bone (unless hidden): faint until hovered, so parts can be found without guessing. */}
        {joints.map((j, i) => {
          if (
            !rig.active[i] ||
            hidden?.has(j.name) ||
            picked.includes(i) ||
            (!bones && i !== hover)
          )
            return null;
          const a = api.toScreen(rig.origin(i));
          const b = api.toScreen(rig.tip(i));
          const on = i === hover;
          const tint = on ? "fill-bone/70 stroke-bone" : "fill-bone/50 stroke-bone/90";
          return (
            <g key={j.name}>
              {Math.hypot(b[0] - a[0], b[1] - a[1]) > 3 ? (
                <path d={boneShape(a, b)} className={tint} strokeWidth={1} strokeLinejoin="round" />
              ) : null}
              <circle
                cx={a[0]}
                cy={a[1]}
                r={on ? 7 : 6}
                className={on ? "fill-none stroke-bone" : "fill-none stroke-bone/80"}
                strokeWidth={1.5}
              />
            </g>
          );
        })}
        {picked.map((i) => {
          const a = api.toScreen(rig.origin(i));
          const b = api.toScreen(rig.tip(i));
          return (
            <g key={`s${i}`}>
              {Math.hypot(b[0] - a[0], b[1] - a[1]) > 3 ? (
                <path
                  d={boneShape(a, b)}
                  className="fill-none stroke-bg/80"
                  strokeWidth={4}
                  strokeLinejoin="round"
                />
              ) : null}
              {Math.hypot(b[0] - a[0], b[1] - a[1]) > 3 ? (
                <path
                  d={boneShape(a, b)}
                  className="fill-bone-picked stroke-fg/90"
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                />
              ) : null}
              <circle
                cx={a[0]}
                cy={a[1]}
                r={i === lead ? 8 : 6}
                className="fill-none stroke-bone-picked"
                strokeWidth={2}
              />
            </g>
          );
        })}
        {hovering ? (
          <Label at={api.toScreen(rig.origin(hover))} muted>
            {partName(joints[hover]?.name ?? "")}
          </Label>
        ) : null}
      </g>
      {o && lead !== null ? (
        <g className="pointer-events-none">
          {tool === "rotate" ? (
            <>
              {/* A dark halo under a light ring, so it reads over any art. */}
              <circle
                cx={o[0]}
                cy={o[1]}
                r={ring}
                className="fill-fg/5 stroke-bg/80"
                strokeWidth={6}
              />
              <circle
                cx={o[0]}
                cy={o[1]}
                r={ring}
                className="fill-none stroke-fg"
                strokeWidth={2}
              />
              {wedge ? (
                <path
                  d={wedge}
                  className="fill-bone-picked/45 stroke-bone-picked"
                  strokeWidth={2}
                />
              ) : null}
              {/* A knob on the ring along the bone: what to grab, and where it points. */}
              {t && Math.hypot(t[0] - o[0], t[1] - o[1]) > 1 ? (
                <circle
                  cx={o[0] + unit(o, t)[0] * ring}
                  cy={o[1] + unit(o, t)[1] * ring}
                  r={6}
                  className="fill-bone-picked stroke-fg"
                  strokeWidth={2}
                />
              ) : null}
            </>
          ) : null}
          {hx && hy
            ? (
                [
                  ["x", hx, "stroke-bad", "fill-bad"],
                  ["y", hy, "stroke-ok", "fill-ok"],
                ] as const
              ).map(([ax, end, line, fill]) => (
                <g key={ax}>
                  <line
                    x1={o[0]}
                    y1={o[1]}
                    x2={end[0]}
                    y2={end[1]}
                    className={line}
                    strokeWidth={2}
                  />
                  {tool === "move" ? (
                    <path d={arrowHead(o, end)} className={fill} />
                  ) : tool === "scale" ? (
                    <rect
                      x={end[0] - 5}
                      y={end[1] - 5}
                      width={10}
                      height={10}
                      rx={1.5}
                      className={fill}
                    />
                  ) : (
                    <circle
                      cx={end[0]}
                      cy={end[1]}
                      r={5}
                      className={cn(fill, "stroke-bg")}
                      strokeWidth={1.5}
                    />
                  )}
                </g>
              ))
            : null}
          {tool === "move" ? (
            <rect
              x={o[0] - 7}
              y={o[1] - 7}
              width={14}
              height={14}
              rx={2}
              className="fill-bone-picked/25 stroke-bone-picked"
              strokeWidth={1.5}
            />
          ) : null}
          {live ? null : (
            <Label at={o}>
              {selected.length > 1
                ? `${partName(joints[lead]?.name ?? "")} +${selected.length - 1}`
                : partName(joints[lead]?.name ?? "")}
            </Label>
          )}
        </g>
      ) : null}
      {box ? (
        <rect
          x={Math.min(box.from[0], box.to[0])}
          y={Math.min(box.from[1], box.to[1])}
          width={Math.abs(box.to[0] - box.from[0])}
          height={Math.abs(box.to[1] - box.from[1])}
          className="pointer-events-none fill-accent/10 stroke-accent"
          strokeWidth={1}
        />
      ) : null}
      {live ? (
        <text
          x={live.p[0] + 16}
          y={live.p[1] + 22}
          className="pointer-events-none fill-fg font-mono text-xs"
          style={{ paintOrder: "stroke", stroke: "var(--bg)", strokeWidth: 3 }}
        >
          {live.text}
        </text>
      ) : null}
    </svg>
  );
}

function Label({ at, muted, children }: { at: Pt; muted?: boolean; children: string }) {
  return (
    <text
      x={at[0] + 10}
      y={at[1] - 10}
      className={cn("text-xs", muted ? "fill-fg/80" : "fill-fg")}
      style={{ paintOrder: "stroke", stroke: "var(--bg)", strokeWidth: 3 }}
    >
      {children}
    </text>
  );
}
