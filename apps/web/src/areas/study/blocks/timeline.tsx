import { Fragment } from "react";
import type { Span } from "@/generated/Span";
import type { TimelineItem } from "@/generated/TimelineItem";
import { Badge, Button, type Tone } from "@/kit";
import { Play } from "@/kit/icons";
import { useLightbox } from "../model";
import { Shot } from "../parts";
import { Empty, series, useWidth } from "./common";
import { num, stagger, ticks } from "./layout";

/** The tags a timeline item can carry, in words and colour. */
const TAGS: Record<string, { word: string; tone: Tone; pin: string }> = {
  teach: { word: "Teaches", tone: "info", pin: "bg-info" },
  new: { word: "New", tone: "accent", pin: "bg-accent" },
  reward: { word: "Reward", tone: "warn", pin: "bg-warn" },
  offer: { word: "Offer", tone: "bad", pin: "bg-bad" },
};

/** `3 min`, `day 2`. */
const when = (at: number, unit: string | undefined) =>
  unit === "day" ? `day ${num(at)}` : unit ? `${num(at)} ${unit}` : num(at);

const RULER = 30;

/** Things in time on a ruler, each at its moment; ones too close drop to a row below. */
export function Timeline({ unit, items }: { unit: string | undefined; items: TimelineItem[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  if (items.length === 0) return <Empty />;
  const shots = items.some((i) => i.shot);
  const card = shots ? 112 : 132;
  const slot = card + 12;
  const lane = shots ? 272 : 116;
  const sorted = [...items].sort((a, b) => a.at - b.at);
  const lo = Math.min(0, sorted[0]?.at ?? 0);
  const hi = sorted[sorted.length - 1]?.at ?? 0;
  // As wide as its room; it only scrolls when that's too narrow to read.
  const track = Math.max(width, Math.min(sorted.length, 3) * slot);
  const x = (at: number) => (hi > lo ? ((at - lo) / (hi - lo)) * (track - card) : 0);
  const xs = sorted.map((i) => x(i.at));
  const lanes = stagger(xs, slot);
  const height = RULER + (Math.max(...lanes) + 1) * lane;
  const marks = ticks(lo, hi, Math.max(2, Math.round(track / 160))).filter((t) => t <= hi);
  return (
    <div ref={ref} className="overflow-x-auto pb-1">
      <div className="relative" style={{ width: track, height }}>
        <span className="absolute inset-x-0 h-0.5 bg-line-2" style={{ top: RULER - 8 }} />
        {marks.map((t) => (
          <span
            key={t}
            className="absolute top-0 text-2xs whitespace-nowrap text-faint"
            style={{ left: x(t) }}
          >
            {when(t, unit)}
          </span>
        ))}
        {sorted.map((item, i) => {
          const tag = item.tag ? TAGS[item.tag] : undefined;
          return (
            <span
              key={`pin-${i.toString()}`}
              className={`absolute size-2.5 rounded-full border-2 border-surface ${tag?.pin ?? "bg-faint"}`}
              style={{ left: xs[i], top: RULER - 12 }}
            />
          );
        })}
        {sorted.map((item, i) => {
          const tag = item.tag ? TAGS[item.tag] : undefined;
          return (
            <div
              key={`${item.at}-${item.label}-${i.toString()}`}
              className="absolute flex flex-col gap-1.5"
              style={{ left: xs[i], top: RULER + (lanes[i] ?? 0) * lane, width: card }}
            >
              <span className="text-2xs font-semibold text-muted">{when(item.at, unit)}</span>
              {item.shot ? (
                <Shot
                  path={item.shot}
                  caption={item.label}
                  className="h-[150px] w-full rounded-[var(--radius-card)] border border-line-2"
                />
              ) : null}
              {item.tag ? (
                <Badge tone={tag?.tone ?? "neutral"} className="max-w-full self-start truncate">
                  {tag?.word ?? item.tag}
                </Badge>
              ) : null}
              <b className="line-clamp-2 text-xs font-semibold text-fg" title={item.label}>
                {item.label}
              </b>
              {item.note ? (
                <span className="line-clamp-2 text-2xs text-faint" title={item.note}>
                  {item.note}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A moment frame by frame: a bar per thing from when it starts to when it ends, in seconds. */
export function Timing({
  length,
  rows,
  clip,
}: {
  length: number;
  rows: Span[];
  clip: string | undefined;
}) {
  const show = useLightbox((s) => s.show);
  if (rows.length === 0 && !clip) return <Empty />;
  const end = length > 0 ? length : Math.max(0, ...rows.map((r) => r.to)) || 1;
  const at = (s: number) => `${Math.min(100, Math.max(0, (s / end) * 100))}%`;
  const marks = ticks(0, end, 6).filter((t) => t <= end + 1e-9);
  return (
    <div className="grid gap-1.5">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
        {rows.map((r, i) => {
          const from = Math.min(r.from, r.to);
          const to = Math.max(r.from, r.to);
          return (
            <Fragment key={`${r.label}-${r.from}-${r.to}`}>
              <span className="max-w-[180px] truncate text-xs text-muted" title={r.label}>
                {r.label}
              </span>
              <span className="relative h-5 rounded-[var(--radius-small)] bg-bg-2">
                <span
                  title={`${num(from)}–${num(to)} s`}
                  className="absolute inset-y-[3px] rounded-[var(--radius-small)]"
                  style={{
                    left: at(from),
                    width: `max(3px, calc(${at(to)} - ${at(from)}))`,
                    background: series(i),
                  }}
                />
              </span>
            </Fragment>
          );
        })}
        {rows.length > 0 ? (
          <>
            <span />
            <span className="relative h-4">
              {marks.map((t) => (
                <span
                  key={t}
                  className="absolute -translate-x-1/2 text-2xs whitespace-nowrap text-faint first:translate-x-0"
                  style={{ left: at(t) }}
                >
                  {num(t)} s
                </span>
              ))}
            </span>
          </>
        ) : null}
      </div>
      {clip ? (
        <div className="flex justify-end pt-1">
          <Button size="sm" variant="outline" icon={Play} onClick={() => show(clip)}>
            Play clip
          </Button>
        </div>
      ) : null}
    </div>
  );
}
