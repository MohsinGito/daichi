import { Fragment, useId } from "react";
import type { Bar } from "@/generated/Bar";
import type { FlowNode } from "@/generated/FlowNode";
import type { Point } from "@/generated/Point";
import { cn } from "@/lib/utils";
import { Cite } from "../parts";
import { Empty, series, useWidth } from "./common";
import { fractions, num, ticks } from "./layout";

const ROW = 52;
const GAP = 10;
const LINK = 72;

/** Where something comes from (left), the pool it fills, and where it goes (right, by share). */
export function Flow({
  sources,
  pool,
  sinks,
}: {
  sources: FlowNode[];
  pool: FlowNode | undefined;
  sinks: FlowNode[];
}) {
  if (sources.length === 0 && sinks.length === 0 && !pool) return <Empty />;
  const column = (n: number) => n * ROW + Math.max(0, n - 1) * GAP;
  const height = Math.max(column(sources.length), column(sinks.length), 96);
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => (height - column(n)) / 2 + i * (ROW + GAP) + ROW / 2);
  // Where the links meet the pool: spread down its side.
  const spread = (n: number) => Array.from({ length: n }, (_, i) => (height * (i + 1)) / (n + 1));
  const thick = (f: number[], known: boolean) => f.map((v) => (known ? 3 + 18 * v : 6));
  const inKnown = sources.some((s) => s.share !== undefined);
  const outKnown = sinks.some((s) => s.share !== undefined);
  const outShare = fractions(sinks.map((s) => s.share));
  const inW = thick(fractions(sources.map((s) => s.share)), inKnown);
  const outW = thick(outShare, outKnown);
  const cols = [
    sources.length ? `minmax(0,1fr) ${LINK}px` : "",
    pool ? "minmax(120px,0.7fr)" : "6px",
    sinks.length ? `${LINK}px minmax(0,1fr)` : "",
  ].join(" ");
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[520px]" style={{ gridTemplateColumns: cols, height }}>
        {sources.length ? (
          <>
            <div className="flex flex-col justify-center" style={{ gap: GAP }}>
              {sources.map((s, i) => (
                <div
                  key={`${s.label}-${i.toString()}`}
                  className="flex items-center justify-end gap-2.5"
                  style={{ height: ROW }}
                >
                  <Words node={s} align="right" />
                  <span
                    className="w-1.5 shrink-0 rounded-[var(--radius-small)] bg-ok"
                    style={{ height: inW[i] }}
                  />
                </div>
              ))}
            </div>
            <Links
              from={rows(sources.length)}
              to={spread(sources.length)}
              widths={inW}
              color={() => "var(--ok)"}
              height={height}
            />
          </>
        ) : null}
        {pool ? (
          <div className="flex flex-col items-center justify-center gap-0.5 rounded-[var(--radius-card)] border border-line-2 bg-surface-2 px-3 text-center">
            <b className="line-clamp-2 text-sm font-semibold text-fg">{pool.label}</b>
            {pool.note ? (
              <span className="line-clamp-3 text-xs text-faint">{pool.note}</span>
            ) : null}
            {pool.share !== undefined ? (
              <span className="text-xs text-muted">{num(pool.share)}%</span>
            ) : null}
            <Cite cite={pool.cite} at={pool.at} className="ml-0" />
          </div>
        ) : (
          <span className="mx-auto h-full w-1.5 rounded-full bg-line-2" />
        )}
        {sinks.length ? (
          <>
            <Links
              from={spread(sinks.length)}
              to={rows(sinks.length)}
              widths={outW}
              color={series}
              height={height}
            />
            <div className="flex flex-col justify-center" style={{ gap: GAP }}>
              {sinks.map((s, i) => (
                <div
                  key={`${s.label}-${i.toString()}`}
                  className="flex items-center gap-2.5"
                  style={{ height: ROW }}
                >
                  <span
                    className="w-1.5 shrink-0 rounded-[var(--radius-small)]"
                    style={{ height: outW[i], background: series(i) }}
                  />
                  <div className="grid min-w-0 flex-1 gap-1">
                    <Words node={s} align="left" />
                    <span className="h-1.5 rounded-full bg-surface-3">
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${(outShare[i] ?? 0) * 100}%`, background: series(i) }}
                      />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function Words({ node, align }: { node: FlowNode; align: "left" | "right" }) {
  return (
    <div className={cn("grid min-w-0", align === "right" && "text-right")}>
      <span className={cn("flex min-w-0 items-center", align === "right" && "justify-end")}>
        <b className="truncate text-sm font-semibold text-fg" title={node.label}>
          {node.label}
        </b>
        {node.share !== undefined ? (
          <span className="ml-1.5 shrink-0 text-xs text-muted">{num(node.share)}%</span>
        ) : null}
        <Cite cite={node.cite} at={node.at} className="shrink-[5]" />
      </span>
      {node.note ? (
        <span className="truncate text-xs text-faint" title={node.note}>
          {node.note}
        </span>
      ) : null}
    </div>
  );
}

/** Ribbons from heights `from` on the left to `to` on the right, `LINK` px apart. */
function Links({
  from,
  to,
  widths,
  color,
  height,
}: {
  from: number[];
  to: number[];
  widths: number[];
  color: (i: number) => string;
  height: number;
}) {
  const m = LINK / 2;
  return (
    <svg width={LINK} height={height} viewBox={`0 0 ${LINK} ${height}`} aria-hidden>
      {from.map((a, i) => {
        const b = to[i] ?? a;
        return (
          <path
            key={`${a}-${b}`}
            d={`M0 ${a} C${m} ${a} ${m} ${b} ${LINK} ${b}`}
            fill="none"
            stroke={color(i)}
            strokeOpacity={0.35}
            strokeWidth={widths[i] ?? 6}
          />
        );
      })}
    </svg>
  );
}

const H = 200;
const PAD = { top: 24, right: 14, bottom: 22, left: 40 };

/** A measured curve; after `until` the ground is hatched: not measured yet. */
export function Curve({
  x,
  y,
  points,
  until,
}: {
  x: string | undefined;
  y: string | undefined;
  points: Point[];
  until: number | undefined;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const hatch = `hatch${useId().replace(/\W/g, "")}`;
  const pts = points
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => a.x - b.x);
  if (pts.length === 0) return <Empty />;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  let x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  // Measuring stopped at (or after) the last point: leave room to show what isn't known.
  if (until !== undefined && until >= x1) x1 = until + Math.max(1, until - x0) * 0.4;
  if (x1 === x0) {
    x0 -= 1;
    x1 += 1;
  }
  const yt = ticks(Math.min(0, ...ys), Math.max(...ys), 4);
  const y0 = yt[0] ?? 0;
  const y1 = Math.max(yt[yt.length - 1] ?? 1, y0 + 1);
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const sx = (v: number) => PAD.left + ((v - x0) / (x1 - x0)) * plotW;
  const sy = (v: number) => PAD.top + plotH - ((v - y0) / (y1 - y0)) * plotH;
  const xt = ticks(x0, x1, Math.max(2, Math.round(plotW / 90))).filter((t) => t >= x0 && t <= x1);
  const cut = until ?? Number.POSITIVE_INFINITY;
  const known = pts.filter((p) => p.x <= cut);
  const after = pts.filter((p) => p.x > cut);
  const guess = [...known.slice(-1), ...after];
  const line = (list: Point[]) => list.map((p) => `${sx(p.x)},${sy(p.y)}`).join(" ");
  const regionX = until !== undefined && until < x1 ? sx(Math.max(until, x0)) : undefined;
  const cites = [
    ...new Map(pts.filter((p) => p.cite).map((p) => [`${p.cite}|${p.at}`, p])).values(),
  ];
  return (
    <div className="grid gap-1">
      {y ? <span className="text-2xs text-faint">{y}</span> : null}
      <div ref={ref} className="h-[200px] min-w-0">
        {width > 0 ? (
          <svg
            width={width}
            height={H}
            viewBox={`0 0 ${width} ${H}`}
            role="img"
            aria-label={[y, x].filter(Boolean).join(" by ") || "A measured curve"}
            className="block"
          >
            <defs>
              <pattern
                id={hatch}
                width={7}
                height={7}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line x1={0} y1={0} x2={0} y2={7} stroke="var(--line-2)" strokeWidth={2} />
              </pattern>
            </defs>
            {yt.map((v) => (
              <g key={`y${v}`}>
                <line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={sy(v)}
                  y2={sy(v)}
                  stroke="var(--line)"
                />
                <text
                  x={PAD.left - 6}
                  y={sy(v) + 3}
                  textAnchor="end"
                  fill="var(--faint)"
                  className="text-2xs"
                >
                  {num(v)}
                </text>
              </g>
            ))}
            {xt.map((v) => (
              <text
                key={`x${v}`}
                x={sx(v)}
                y={H - 6}
                textAnchor="middle"
                fill="var(--faint)"
                className="text-2xs"
              >
                {num(v)}
              </text>
            ))}
            {regionX !== undefined ? (
              <g>
                <rect
                  x={regionX}
                  y={PAD.top}
                  width={Math.max(0, sx(x1) - regionX)}
                  height={plotH}
                  fill={`url(#${hatch})`}
                  opacity={0.6}
                />
                {sx(x1) - regionX > 90 ? (
                  <text
                    x={(regionX + sx(x1)) / 2}
                    y={PAD.top - 8}
                    textAnchor="middle"
                    fill="var(--faint)"
                    className="text-2xs italic"
                  >
                    not measured yet
                  </text>
                ) : null}
              </g>
            ) : null}
            {guess.length > 1 ? (
              <polyline
                points={line(guess)}
                fill="none"
                stroke="var(--faint)"
                strokeWidth={2}
                strokeDasharray="5 5"
              />
            ) : null}
            {known.length > 1 ? (
              <polyline points={line(known)} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
            ) : null}
            {pts.map((p, i) => {
              const measured = p.x <= cut;
              return (
                <g key={`${p.x}-${p.y}-${i.toString()}`}>
                  <circle
                    cx={sx(p.x)}
                    cy={sy(p.y)}
                    r={4.5}
                    fill={measured ? "var(--accent)" : "var(--surface)"}
                    stroke={measured ? "var(--surface)" : "var(--faint)"}
                    strokeWidth={2}
                  >
                    <title>{`${p.label ? `${p.label}: ` : ""}${num(p.x)}, ${num(p.y)}`}</title>
                  </circle>
                  {p.label ? (
                    <text
                      x={sx(p.x)}
                      y={sy(p.y) - 10}
                      textAnchor="middle"
                      fill="var(--fg)"
                      className="text-2xs font-semibold"
                    >
                      {p.label}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-y-1 text-2xs text-faint">
          {cites.length ? "From" : null}
          {cites.map((p) => (
            <Cite key={`${p.cite}|${p.at}`} cite={p.cite} at={p.at} />
          ))}
        </span>
        {x ? <span className="text-2xs text-faint">{x}</span> : null}
      </div>
    </div>
  );
}

/** Shares and sizes: a bar each, as long as its value against the largest. */
export function Bars({ bars }: { bars: Bar[] }) {
  if (bars.length === 0) return <Empty />;
  const f = fractions(bars.map((b) => b.value));
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
      {bars.map((b, i) => (
        <Fragment key={`${b.label}-${i.toString()}`}>
          <span className="max-w-[160px] truncate text-xs text-muted" title={b.label}>
            {b.label}
          </span>
          <span className="h-2.5 rounded-full bg-surface-2">
            <span
              className="block h-full rounded-full"
              style={{ width: `${(f[i] ?? 0) * 100}%`, background: series(0) }}
            />
          </span>
          <span className="text-xs font-semibold whitespace-nowrap text-fg">
            {num(b.value)}
            {b.unit ? (b.unit.startsWith("%") ? b.unit : ` ${b.unit}`) : ""}
          </span>
          {b.note ? (
            <span
              className="col-start-2 col-end-4 -mt-1.5 truncate text-2xs text-faint"
              title={b.note}
            >
              {b.note}
            </span>
          ) : null}
        </Fragment>
      ))}
    </div>
  );
}
