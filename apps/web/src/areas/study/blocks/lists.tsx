import { Fragment } from "react";
import type { Person } from "@/generated/Person";
import type { Row } from "@/generated/Row";
import type { Step } from "@/generated/Step";
import type { Swatch } from "@/generated/Swatch";
import { ArrowRight } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { Cite, Shot } from "../parts";
import { Empty } from "./common";

/** A ladder: evolution steps, tiers, left to right, onto more rows when there are many. */
export function Steps({ steps }: { steps: Step[] }) {
  if (steps.length === 0) return <Empty />;
  const shots = steps.some((s) => s.shot);
  return (
    <div className="flex flex-wrap gap-y-4">
      {steps.map((s, i) => (
        // A step and the arrow into it wrap to the next row together.
        <div key={`${s.label}-${i.toString()}`} className="flex max-w-[184px] flex-1 items-start">
          {i > 0 ? (
            <ArrowRight className={cn("size-4 shrink-0 text-faint", shots ? "mt-7" : "mt-4")} />
          ) : null}
          <div className="flex min-w-[88px] flex-1 flex-col items-center gap-1.5 px-1 text-center">
            <span
              className={cn(
                "grid shrink-0 place-items-center overflow-hidden rounded-[var(--radius-card)] border-2 border-line-2 bg-surface-3 text-sm font-semibold text-muted",
                shots ? "size-[72px]" : "size-12",
              )}
              style={
                s.color ? (s.shot ? { borderColor: s.color } : { background: s.color }) : undefined
              }
            >
              {s.shot ? (
                <Shot path={s.shot} caption={s.label} small={false} className="size-full" />
              ) : s.color ? null : (
                i + 1
              )}
            </span>
            <b className="line-clamp-2 text-xs font-semibold text-fg" title={s.label}>
              {s.label}
            </b>
            {s.note ? (
              <span className="line-clamp-3 text-2xs text-faint" title={s.note}>
                {s.note}
              </span>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Key numbers, unlocks, prices: a key and what it says, with where it came from. */
export function Rows({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return <Empty />;
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 [&>*:nth-last-child(-n+2)]:border-b-0">
      {rows.map((r, i) => (
        <Fragment key={`${r.key}-${i.toString()}`}>
          <span
            className="max-w-[180px] truncate border-b border-line py-1.5 text-sm font-semibold text-accent"
            title={r.key}
          >
            {r.key}
          </span>
          <span className="border-b border-line py-1.5 text-sm text-muted">
            {r.text}
            <Cite cite={r.cite} at={r.at} />
          </span>
        </Fragment>
      ))}
    </div>
  );
}

/** What players love and what they hate, side by side. */
export function Voices({ good, bad }: { good: string[]; bad: string[] }) {
  if (good.length === 0 && bad.length === 0) return <Empty />;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
      {good.length ? <Voice good title="What players love" lines={good} /> : null}
      {bad.length ? <Voice good={false} title="What players hate" lines={bad} /> : null}
    </div>
  );
}

function Voice({ good, title, lines }: { good: boolean; title: string; lines: string[] }) {
  return (
    <div
      className={cn(
        "grid content-start gap-1.5 rounded-[var(--radius-card)] border px-3 py-2.5",
        good ? "border-ok/30 bg-ok/10" : "border-bad/30 bg-bad/10",
      )}
    >
      <b className={cn("text-xs font-semibold", good ? "text-ok" : "text-bad")}>{title}</b>
      <ul className="grid gap-1">
        {lines.map((line, i) => (
          <li key={`${line}-${i.toString()}`} className="text-sm text-fg">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Who's who: a card each, with their picture and what they say. */
export function Cast({ people }: { people: Person[] }) {
  if (people.length === 0) return <Empty />;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
      {people.map((p, i) => (
        <div
          key={`${p.name}-${i.toString()}`}
          className="flex gap-3 rounded-[var(--radius-card)] border border-line bg-bg-2 p-3"
        >
          <Shot
            path={p.shot}
            caption={p.name}
            small={false}
            className="h-24 w-[70px] shrink-0 rounded-[var(--radius-card)]"
          />
          <div className="grid min-w-0 content-start gap-1">
            <b className="truncate text-sm font-semibold text-fg" title={p.name}>
              {p.name}
            </b>
            {p.role ? <span className="line-clamp-2 text-xs text-faint">{p.role}</span> : null}
            {p.quote ? (
              <p className="mt-1 rounded-[var(--radius-card)] rounded-tl-[var(--radius-small)] bg-surface-2 px-2.5 py-1.5 text-xs text-fg">
                {p.quote}
              </p>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The game's colours, each with its hex and its job. */
export function Palette({ colors }: { colors: Swatch[] }) {
  if (colors.length === 0) return <Empty />;
  return (
    <div className="flex flex-wrap gap-2.5">
      {colors.map((c, i) => (
        <div key={`${c.hex}-${i.toString()}`} className="grid w-[92px] gap-1">
          <span
            className="h-[46px] rounded-[var(--radius-card)] border border-line"
            style={{ background: c.hex }}
          />
          {c.label ? (
            <span className="truncate text-xs text-muted" title={c.label}>
              {c.label}
            </span>
          ) : null}
          <span className="selectable truncate font-mono text-2xs text-faint uppercase">
            {c.hex}
          </span>
        </div>
      ))}
    </div>
  );
}
