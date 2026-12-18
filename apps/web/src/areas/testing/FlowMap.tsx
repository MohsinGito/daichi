import { type ReactNode, useMemo, useState } from "react";
import { dragRef } from "@/data/attach";
import type { TestRun } from "@/generated/TestRun";
import { Badge, Spinner, Status, type Tone, toneBg } from "@/kit";
import { Crosshair, RotateCcw } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { CanvasViewport } from "../shared/canvas/CanvasViewport";
import { Pic } from "../study/parts";
import { COLUMN, chainOf, flowLayout, type Link, NODE_H, type Placed, pileTone, TOP } from "./flow";
import {
  fixKey,
  fixStand,
  foundKey,
  foundStand,
  isActive,
  isFixed,
  lanes,
  sortOf,
  testKey,
  testStand,
} from "./model";
import { type Open, TypeMark } from "./Tickets";

const STROKE: Record<Tone, string> = {
  ok: "var(--ok)",
  warn: "var(--warn)",
  bad: "var(--bad)",
  info: "var(--info)",
  iris: "var(--iris)",
  accent: "var(--accent)",
  neutral: "var(--line-2)",
};

/**
 * A run as one map, left to right: goals → tests → the problems each found → the fixes, joined
 * by lines that run while an agent works on them. Pointing at a box lights up everything joined
 * to it; a click opens its ticket. On the canvas the Art editor uses (drag, zoom, F fits).
 */
export function FlowMap({ run, onOpen }: { run: TestRun; onOpen: (open: Open) => void }) {
  // Tests whose pile of problems is open.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (test: string) =>
    setOpen((o) => {
      const next = new Set(o);
      if (!next.delete(test)) next.add(test);
      return next;
    });
  const layout = useMemo(() => flowLayout(run, open), [run, open]);
  const [hover, setHover] = useState<string | null>(null);
  const hot = useMemo(() => (hover ? chainOf(layout.links, hover) : null), [hover, layout.links]);
  const box = (key: string) => layout.boxes.get(key);
  const dim = (key: string) => hot !== null && !hot.has(key);
  const planning = isActive(run.plan);
  const goals = lanes(run);

  // Boxes still to come, so the map shows its whole shape from the start.
  const later: { col: keyof typeof COLUMN; text: ReactNode }[] = [];
  if (run.tests.length === 0 && !planning)
    later.push({ col: "test", text: "No tests were written." });
  if (run.found.length === 0)
    later.push({
      col: "found",
      text: "Problems the agents find show here, joined to the test that found them.",
    });
  if (run.fixes.length === 0)
    later.push({
      col: "fix",
      text: run.found.length
        ? "When playing ends, an agent sorts each problem and plans the fixes here."
        : "Then the fix plan, in the order the fixes go.",
    });
  const height = layout.bottom + (planning ? NODE_H + 16 : 0) + 24;

  return (
    <CanvasViewport label="Test run map" fitKey={run.id} tall>
      {() => (
        <div
          className="relative"
          style={{ width: layout.width, height }}
          onPointerLeave={() => setHover(null)}
        >
          <Heading col="goal" label="Goals" count={goals.length} />
          <Heading col="test" label="Tests" count={run.tests.length} />
          <Heading col="found" label="Problems found" count={run.found.length} />
          <Heading col="fix" label="Fix plan" count={run.fixes.length} />

          <svg
            aria-hidden
            width={layout.width}
            height={height}
            className="pointer-events-none absolute top-0 left-0 overflow-visible"
          >
            {layout.links.map((l) => {
              const a = box(l.from);
              const b = box(l.to);
              if (!a || !b) return null;
              const lit = !!(hot?.has(l.from) && hot.has(l.to));
              return (
                <Line
                  key={`${l.from}>${l.to}`}
                  link={l}
                  from={a}
                  to={b}
                  lit={lit}
                  dim={hot !== null && !lit}
                />
              );
            })}
          </svg>

          {goals.map((g) => {
            const key = `goal:${g.goal}`;
            const at = box(key);
            if (!at) return null;
            return (
              <div
                key={key}
                onPointerEnter={() => setHover(key)}
                style={place(at)}
                className={cn(
                  "absolute flex items-center gap-2.5 rounded-full border border-line-2 bg-surface-2 pr-4 pl-1.5 text-sm font-semibold shadow-raised transition-opacity",
                  dim(key) && "opacity-20",
                )}
              >
                <span className="grid size-7.5 shrink-0 place-items-center rounded-full bg-iris/15 text-iris">
                  <Crosshair className="size-3.5" />
                </span>
                <span className="truncate">{g.goal}</span>
                <span className="text-xs font-normal text-faint tabular-nums">
                  {g.tests.length}
                </span>
              </div>
            );
          })}

          {run.tests.map((t) => {
            const key = `test:${t.id}`;
            const at = box(key);
            if (!at) return null;
            const s = testStand(run, t);
            return (
              <Node
                key={key}
                at={at}
                tone={s.tone}
                live={s.live}
                waiting={s.kind === "waiting"}
                dim={dim(key)}
                drag={t.file}
                title={t.title}
                lead={<TypeMark kind="test" tone={s.tone} />}
                onHover={() => setHover(key)}
                onOpen={() => onOpen({ kind: "test", id: t.id })}
              >
                <span className="shrink-0 font-mono text-2xs text-faint">{testKey(run, t)}</span>
                <Status word={s.word} tone={s.tone} live={s.live} className="shrink-0 text-2xs" />
              </Node>
            );
          })}

          {run.found.map((f) => {
            const key = `found:${f.id}`;
            const at = box(key);
            if (!at) return null;
            const s = foundStand(run, f);
            const fixed = isFixed(f);
            return (
              <Node
                key={key}
                at={at}
                tone={s.tone}
                live={false}
                asks={sortOf(f) === "you" && !fixed}
                dim={dim(key)}
                drag={f.file}
                title={f.title}
                lead={
                  <Pic
                    path={f.picture}
                    small
                    className="h-11 w-14 shrink-0 rounded-[var(--radius-small)] object-cover"
                  />
                }
                onHover={() => setHover(key)}
                onOpen={() => onOpen({ kind: "found", id: f.id })}
              >
                <span
                  className={cn("shrink-0 font-mono text-2xs text-faint", fixed && "line-through")}
                >
                  {foundKey(run, f)}
                </span>
                <Badge tone={s.tone}>{s.word}</Badge>
                {f.place ? <span className="truncate">{f.place}</span> : null}
              </Node>
            );
          })}

          {[...layout.piles].map(([test, found]) => {
            const key = `pile:${test}`;
            const at = box(key);
            if (!at) return null;
            const words = new Map<string, { tone: Tone; n: number }>();
            for (const f of found) {
              const s = foundStand(run, f);
              const w = words.get(s.word) ?? { tone: s.tone, n: 0 };
              w.n += 1;
              words.set(s.word, w);
            }
            return (
              <Node
                key={key}
                at={at}
                tone={pileTone(run, found)}
                live={false}
                stacked
                dim={dim(key)}
                title={`${found.length} problems`}
                lead={
                  <Pic
                    path={found.find((f) => f.picture)?.picture}
                    small
                    className="h-11 w-14 shrink-0 rounded-[var(--radius-small)] object-cover"
                  />
                }
                onHover={() => setHover(key)}
                onOpen={() => toggle(test)}
              >
                {[...words].map(([word, w]) => (
                  <Badge key={word} tone={w.tone}>
                    {w.n} {word}
                  </Badge>
                ))}
              </Node>
            );
          })}

          {layout.folds.map((test) => {
            const at = box(`fold:${test}`);
            if (!at) return null;
            return (
              <button
                key={test}
                type="button"
                onClick={() => toggle(test)}
                style={place(at)}
                className="absolute rounded-[var(--radius-control)] text-xs text-faint hover:bg-surface hover:text-fg"
              >
                Fold these {run.found.filter((f) => f.test === test).length} problems
              </button>
            );
          })}

          {run.fixes.map((x) => {
            const key = `fix:${x.id}`;
            const at = box(key);
            if (!at) return null;
            const s = fixStand(run, x);
            return (
              <Node
                key={key}
                at={at}
                tone={s.tone}
                live={s.live}
                dim={dim(key)}
                drag={x.file}
                title={x.title}
                lead={<TypeMark kind="fix" tone={s.tone} />}
                onHover={() => setHover(key)}
                onOpen={() => onOpen({ kind: "fix", id: x.id })}
              >
                <span className="shrink-0 font-mono text-2xs text-faint">{fixKey(run, x)}</span>
                <Status word={s.word} tone={s.tone} live={s.live} className="shrink-0 text-2xs" />
                {x.retest ? (
                  <span className="flex min-w-0 items-center gap-1">
                    <RotateCcw aria-hidden className="size-3 shrink-0" />
                    <span className="truncate">{x.retest}</span>
                  </span>
                ) : null}
              </Node>
            );
          })}

          {planning ? (
            <Later at={{ x: COLUMN.test.x, y: layout.bottom + 16, w: COLUMN.test.w, h: NODE_H }}>
              <Spinner className="size-3.5 text-iris" />
              More tests landing…
            </Later>
          ) : null}
          {later.map((l) => (
            <Later key={l.col} at={{ ...COLUMN[l.col], y: TOP, h: 96 }}>
              {l.text}
            </Later>
          ))}
        </div>
      )}
    </CanvasViewport>
  );
}

const place = (at: Pick<Placed, "x" | "y" | "w" | "h">) => ({
  left: at.x,
  top: at.y,
  width: at.w,
  height: at.h,
});

function Heading({
  col,
  label,
  count,
}: {
  col: keyof typeof COLUMN;
  label: string;
  count: number;
}) {
  return (
    <h3
      className="absolute top-0 flex items-center gap-2 text-2xs font-semibold tracking-wider whitespace-nowrap text-faint uppercase"
      style={{ left: COLUMN[col].x }}
    >
      {label}
      <span className="font-medium text-muted tabular-nums">{count}</span>
    </h3>
  );
}

/** One box: a stripe in its tone, what it is, its title, and a line of what it says. */
function Node({
  at,
  tone,
  live,
  waiting,
  stacked,
  asks,
  dim,
  drag,
  title,
  lead,
  children,
  onHover,
  onOpen,
}: {
  at: Placed;
  tone: Tone;
  live: boolean;
  waiting?: boolean;
  /** It stands for several boxes (a pile of problems). */
  stacked?: boolean;
  /** It holds a question for the user. */
  asks?: boolean;
  dim: boolean;
  /** The file it is, project-relative: the box drags as it. */
  drag?: string;
  title: string;
  lead: ReactNode;
  children: ReactNode;
  onHover: () => void;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerEnter={onHover}
      {...(drag ? dragRef(`file:${drag}`, title.slice(0, 48)) : {})}
      style={place(at)}
      className={cn(
        "absolute flex items-center gap-2.5 overflow-hidden rounded-[var(--radius-card)] border border-line-2 bg-surface pr-3 text-left shadow-raised transition-[opacity,border-color] hover:border-muted",
        live && "border-iris/70 ring-3 ring-iris/15",
        asks && "border-warn/60 ring-3 ring-warn/10",
        waiting && "border-dashed opacity-65",
        stacked && "shadow-[4px_4px_0_-1px_var(--surface-2),4px_4px_0_0_var(--line-2)]",
        dim && "opacity-20",
      )}
    >
      <span aria-hidden className={cn("w-1 self-stretch", toneBg[tone])} />
      {lead}
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="truncate text-sm font-medium">{title}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-2xs whitespace-nowrap text-faint">
          {children}
        </span>
      </span>
      {live ? (
        <span
          aria-hidden
          className="absolute right-0 bottom-0 left-1 h-0.5 animate-breathe bg-iris/70"
        />
      ) : null}
    </button>
  );
}

/** A curve from a box's right side to the next one's left, in the tone of where it goes. */
function Line({
  link,
  from,
  to,
  lit,
  dim,
}: {
  link: Link;
  from: Placed;
  to: Placed;
  lit: boolean;
  dim: boolean;
}) {
  const x1 = from.x + from.w;
  const y1 = from.y + from.h / 2;
  const x2 = to.x;
  const y2 = to.y + to.h / 2;
  const mx = (x1 + x2) / 2;
  const d = `M ${x1} ${y1} C ${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
  const stroke = STROKE[link.tone];
  // Faded per path, not per group: a faded group of moving dashes draws badly.
  const fade = dim ? 0.08 : link.soft ? 0.5 : 0.8;
  return (
    <g>
      {(link.live && !dim) || lit ? (
        <path d={d} fill="none" stroke={stroke} strokeWidth={6} strokeOpacity={0.12} />
      ) : null}
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeOpacity={fade}
        strokeWidth={lit ? 2.25 : 1.5}
        strokeLinecap="round"
        strokeDasharray={link.live ? "6 6" : link.soft ? "3 5" : undefined}
        className={link.live ? "animate-flow" : undefined}
      />
    </g>
  );
}

function Later({ at, children }: { at: Omit<Placed, "key">; children: ReactNode }) {
  return (
    <div
      style={place(at)}
      className="absolute flex items-center gap-2.5 rounded-[var(--radius-card)] border border-dashed border-line-2 px-4 text-sm text-faint"
    >
      {children}
    </div>
  );
}
