import type { GraphEdge } from "@/generated/GraphEdge";
import type { GraphNode } from "@/generated/GraphNode";
import type { Step } from "@/generated/Step";
import { cn } from "@/lib/utils";
import { Shot } from "../parts";
import { Empty, series, useWidth, Wires } from "./common";
import { exit, layers, type P, ring } from "./layout";

/** A node's box (`w`, `h`) and the ellipse its wires start from (`rx`, `ry`). */
const WITH_SHOT = { w: 128, h: 150, rx: 50, ry: 76 };
const PLAIN = { w: 136, h: 44, rx: 70, ry: 24 };
const PAD = 16;

/** A loop around a ring (`layout: loop`), or a left-to-right map of what leads where. */
export function Graph({
  layout,
  nodes,
  edges,
}: {
  layout: string | undefined;
  nodes: GraphNode[];
  edges: GraphEdge[];
}) {
  const [ref, room] = useWidth<HTMLDivElement>();
  if (nodes.length === 0) return <Empty />;
  const shots = nodes.some((n) => n.shot);
  const size = shots ? WITH_SHOT : PLAIN;
  const loop = layout === "loop";
  const place = loop
    ? loopPlaces(nodes.length, size, shots, room)
    : mapPlaces(nodes, edges, size, shots, room);
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  // A loop drawn without arrows goes around in the order it was written.
  const links: GraphEdge[] =
    loop && edges.length === 0
      ? nodes.map((n, i) => ({ from: n.id, to: nodes[(i + 1) % nodes.length]?.id ?? n.id }))
      : edges;
  const wires = links.flatMap((e) => {
    const i = index.get(e.from);
    const j = index.get(e.to);
    if (i === undefined || j === undefined || i === j) return [];
    const a = place.at[i];
    const b = place.at[j];
    if (!a || !b) return [];
    // On a map, an arrow going back (or down its own column) bows so it doesn't hide the others.
    const back = (place.col[j] ?? 0) <= (place.col[i] ?? 0);
    return [
      {
        a: exit(a, b, size.rx, size.ry),
        b: exit(b, a, size.rx, size.ry),
        bend: loop ? 0.18 : back ? 0.3 : 0,
        label: e.label,
      },
    ];
  });
  // Still too wide once squeezed: the whole drawing shrinks a little before it scrolls.
  const zoom = room > 0 ? Math.max(0.7, Math.min(1, room / place.width)) : 1;
  return (
    <div
      ref={ref}
      className="dot-grid overflow-x-auto rounded-[var(--radius-card)] border border-line bg-bg-2"
    >
      <div className="relative mx-auto" style={{ width: place.width, height: place.height, zoom }}>
        <Wires width={place.width} height={place.height} wires={wires} />
        {nodes.map((n, i) => (
          <Node
            key={`${n.id}-${i.toString()}`}
            node={n}
            at={place.at[i] ?? { x: 0, y: 0 }}
            width={size.w}
          />
        ))}
      </div>
    </div>
  );
}

/** Where each node sits; `col`: its column on a map. */
type Places = { width: number; height: number; at: P[]; col: number[] };

/**
 * Both squeeze sideways to fit `room` (the width there is, 0 before it's measured), down to where
 * the nodes would touch; only then does the drawing scroll.
 */
function loopPlaces(n: number, size: typeof PLAIN, shots: boolean, room: number): Places {
  const r = Math.max(shots ? 150 : 90, n * (shots ? 26 : 18));
  const fit = room > 0 ? (room - size.w - 2 * PAD) / 2 : Number.POSITIVE_INFINITY;
  const rx = Math.min(r * 1.4, Math.max(r, fit));
  const width = 2 * rx + size.w + 2 * PAD;
  const height = 2 * r + size.h + 2 * PAD;
  return {
    width,
    height,
    at: ring(n, { x: width / 2, y: height / 2 }, rx, r),
    col: [],
  };
}

function mapPlaces(
  nodes: GraphNode[],
  edges: GraphEdge[],
  size: typeof PLAIN,
  shots: boolean,
  room: number,
): Places {
  const grid = layers(
    nodes.map((n) => n.id),
    edges,
  );
  const rowH = size.h + (shots ? 36 : 24);
  const count = new Map<number, number>();
  for (const g of grid) count.set(g.col, (count.get(g.col) ?? 0) + 1);
  const cols = Math.max(1, ...grid.map((g) => g.col + 1));
  const fit =
    room > 0 && cols > 1 ? (room - 2 * PAD - size.w) / (cols - 1) : Number.POSITIVE_INFINITY;
  const colW = Math.max(size.w + 20, Math.min(size.w + 64, fit));
  const rows = Math.max(1, ...count.values());
  return {
    width: 2 * PAD + (cols - 1) * colW + size.w,
    height: 2 * PAD + (rows - 1) * rowH + size.h,
    at: grid.map((g) => ({
      x: PAD + g.col * colW + size.w / 2,
      y: PAD + ((rows - (count.get(g.col) ?? 1)) / 2 + g.row) * rowH + size.h / 2,
    })),
    col: grid.map((g) => g.col),
  };
}

function Node({ node, at, width }: { node: GraphNode; at: P; width: number }) {
  const words = (
    <>
      <b className="line-clamp-2 text-xs font-semibold text-fg" title={node.label}>
        {node.label}
      </b>
      {node.note ? (
        <span className="line-clamp-2 text-2xs text-faint" title={node.note}>
          {node.note}
        </span>
      ) : null}
    </>
  );
  return (
    <div
      className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 text-center"
      style={{ left: at.x, top: at.y, width }}
    >
      {node.shot ? (
        <>
          <Shot
            path={node.shot}
            caption={node.label}
            className="h-[96px] w-[64px] shrink-0 rounded-[var(--radius-card)] border-2 border-accent shadow-[var(--shadow)]"
          />
          {words}
        </>
      ) : (
        <div className="flex w-full flex-col items-center rounded-[var(--radius-card)] border border-line-2 bg-surface-2 px-2.5 py-1.5">
          {words}
        </div>
      )}
    </div>
  );
}

/** Who beats who: items around a circle, each pointing at the next. */
export function Cycle({ items }: { items: Step[] }) {
  if (items.length === 0) return <Empty />;
  const n = items.length;
  const dot = 44;
  const label = 104;
  const r = Math.max(72, n * 17);
  const width = 2 * (r + dot / 2 + 8 + label);
  const height = 2 * (r + dot / 2 + 8 + 32);
  const c = { x: width / 2, y: height / 2 };
  const at = ring(n, c, r, r);
  const edge = dot / 2 + 5;
  const wires =
    n > 1
      ? at.map((a, i) => {
          const b = at[(i + 1) % n] ?? a;
          return { a: exit(a, b, edge, edge), b: exit(b, a, edge, edge), bend: 0.12 };
        })
      : [];
  return (
    <div className="overflow-x-auto">
      <div className="relative mx-auto" style={{ width, height }}>
        <Wires width={width} height={height} wires={wires} color="var(--muted)" />
        {items.map((item, i) => {
          const p = at[i] ?? c;
          const u = n === 1 ? { x: 0, y: 1 } : { x: (p.x - c.x) / r, y: (p.y - c.y) / r };
          const side = u.x > 0.4 ? "right" : u.x < -0.4 ? "left" : u.y < 0 ? "top" : "bottom";
          return (
            <div key={`${item.label}-${i.toString()}`}>
              <span
                className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center overflow-hidden rounded-full border-2 border-surface shadow-[var(--shadow)]"
                style={{
                  left: p.x,
                  top: p.y,
                  width: dot,
                  height: dot,
                  background: item.color ?? series(i),
                }}
              >
                {item.shot ? (
                  <Shot path={item.shot} caption={item.label} className="size-full rounded-full" />
                ) : null}
              </span>
              <span
                className={cn(
                  "absolute flex flex-col",
                  side === "right" && "-translate-y-1/2 items-start text-left",
                  side === "left" && "-translate-x-full -translate-y-1/2 items-end text-right",
                  side === "top" && "-translate-x-1/2 -translate-y-full items-center text-center",
                  side === "bottom" && "-translate-x-1/2 items-center text-center",
                )}
                style={{
                  left: p.x + u.x * (dot / 2 + 8),
                  top: p.y + u.y * (dot / 2 + 8),
                  maxWidth: label,
                }}
              >
                <b className="max-w-full truncate text-xs font-semibold text-fg" title={item.label}>
                  {item.label}
                </b>
                {item.note ? (
                  <span className="max-w-full truncate text-2xs text-faint" title={item.note}>
                    {item.note}
                  </span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
