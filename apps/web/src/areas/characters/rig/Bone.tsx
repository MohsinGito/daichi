import type { Pt } from "@daichi/runtime/rig";
import { cn } from "@/lib/utils";
import { partName } from "../animate/words";

/**
 * One bone on the canvas, the same in Build and Animate: a narrow diamond from where the joint
 * bends to its tip with a round head, filled with the joint's colour and outlined dark so it reads
 * on any art. A joint with no length is a small cross. All in screen pixels.
 */
export type BoneState = "idle" | "hover" | "picked";

/** Shorter than this (screen px), a bone is drawn as a cross. */
const SHORT = 4;

/** How wide a bone is at its widest, from its length. */
const width = (len: number) => Math.max(2.5, Math.min(8, len * 0.12));

/** The diamond: from the head, widest a fifth of the way along, to a point at the tip. */
function body(o: Pt, t: Pt, w: number): string {
  const dx = t[0] - o[0];
  const dy = t[1] - o[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * w;
  const ny = (dx / len) * w;
  const mx = o[0] + dx * 0.2;
  const my = o[1] + dy * 0.2;
  const f = (n: number) => n.toFixed(1);
  return `M${f(o[0])} ${f(o[1])}L${f(mx + nx)} ${f(my + ny)}L${f(t[0])} ${f(t[1])}L${f(mx - nx)} ${f(my - ny)}Z`;
}

export function Bone({
  at,
  tip,
  color,
  state = "idle",
}: {
  /** Where it bends, screen px. */
  at: Pt;
  tip: Pt;
  /** The joint's colour (`#rrggbb`); the bone colour when it has none. */
  color?: string | undefined;
  state?: BoneState;
}) {
  const len = Math.hypot(tip[0] - at[0], tip[1] - at[1]);
  const fill = color ? { fill: color } : undefined;
  const tone = color ? "" : "fill-bone";
  const alpha = state === "idle" ? 0.72 : 1;
  const picked = state === "picked";
  if (len < SHORT) {
    const s = picked ? 6 : 5;
    const d = `M${at[0] - s} ${at[1]}H${at[0] + s}M${at[0]} ${at[1] - s}V${at[1] + s}`;
    return (
      <g>
        <path d={d} className="stroke-bone-line" strokeWidth={4} strokeLinecap="round" />
        <path
          d={d}
          className={picked ? "stroke-bone-picked" : color ? "" : "stroke-bone"}
          style={color && !picked ? { stroke: color } : undefined}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </g>
    );
  }
  const w = width(len);
  const head = w + (picked ? 2 : 1.5);
  const path = body(at, tip, w);
  return (
    <g>
      {picked ? (
        <>
          <path
            d={path}
            className="fill-none stroke-bone-line"
            strokeWidth={5}
            strokeLinejoin="round"
          />
          <circle
            cx={at[0]}
            cy={at[1]}
            r={head}
            className="fill-none stroke-bone-line"
            strokeWidth={5}
          />
        </>
      ) : null}
      <path
        d={path}
        className={cn(tone, picked ? "stroke-bone-picked" : "stroke-bone-line")}
        style={fill}
        fillOpacity={alpha}
        strokeWidth={picked ? 2 : 1.25}
        strokeLinejoin="round"
      />
      <circle
        cx={at[0]}
        cy={at[1]}
        r={head}
        className={cn(tone, picked ? "stroke-bone-picked" : "stroke-bone-line")}
        style={fill}
        fillOpacity={alpha}
        strokeWidth={picked ? 2 : 1.25}
      />
      {state === "hover" ? (
        <circle
          cx={at[0]}
          cy={at[1]}
          r={head + 3}
          className="fill-none stroke-fg/60"
          strokeWidth={1}
        />
      ) : null}
    </g>
  );
}

/**
 * A joint's name in a small tag at its bone's middle. Clicking it picks the joint (`onPick`);
 * without `onPick` it is only shown.
 */
export function BoneTag({
  at,
  tip,
  name,
  picked = false,
  onPick,
}: {
  at: Pt;
  tip: Pt;
  name: string;
  picked?: boolean;
  onPick?: ((name: string) => void) | undefined;
}) {
  const text = partName(name);
  const x = (at[0] + tip[0]) / 2;
  const y = (at[1] + tip[1]) / 2;
  // About 6 px a letter at this size: near enough to centre the text in its tag.
  const w = text.length * 6 + 12;
  return (
    <g
      className={cn(onPick ? "pointer-events-auto cursor-pointer" : "pointer-events-none")}
      onPointerDown={
        onPick
          ? (e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              e.preventDefault();
              onPick(name);
            }
          : undefined
      }
    >
      <rect
        x={x - w / 2}
        y={y - 9}
        width={w}
        height={18}
        rx={9}
        className={cn(
          "stroke-bone-line",
          picked ? "fill-bone-picked" : "fill-surface/90 hover:fill-surface-3",
        )}
        strokeWidth={1}
      />
      <text
        x={x}
        y={y + 3.5}
        textAnchor="middle"
        className={cn("text-[11px]", picked ? "fill-bg font-medium" : "fill-fg")}
      >
        {text}
      </text>
    </g>
  );
}
