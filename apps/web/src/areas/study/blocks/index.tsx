import type { JSX, ReactNode } from "react";
import { dragRef } from "@/data/attach";
import type { Block } from "@/generated/Block";
import { Bars, Curve, Flow } from "./charts";
import { Cycle, Graph } from "./graph";
import { Cast, Palette, Rows, Steps, Voices } from "./lists";
import { Annotated, Clips, Shots } from "./media";
import { Timeline, Timing } from "./timeline";

/**
 * One drawing of a game's page, as the study wrote it, in a card with its title and note. `drag`:
 * its ref, to drag it into the chat.
 */
export function BlockView({ block, drag }: { block: Block; drag?: string }): JSX.Element {
  return (
    <figure
      {...(drag ? dragRef(drag, block.title ?? block.type) : {})}
      className="grid min-w-0 grid-cols-1 content-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4"
    >
      {block.title || block.note ? (
        <figcaption className="grid gap-0.5">
          {block.title ? (
            <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">
              {block.title}
            </h4>
          ) : null}
          {block.note ? <p className="text-xs text-faint">{block.note}</p> : null}
        </figcaption>
      ) : null}
      {body(block)}
    </figure>
  );
}

function body(b: Block): ReactNode {
  switch (b.type) {
    case "graph":
      return <Graph layout={b.layout} nodes={b.nodes} edges={b.edges} />;
    case "timeline":
      return <Timeline unit={b.unit} items={b.items} />;
    case "flow":
      return <Flow sources={b.sources} pool={b.pool} sinks={b.sinks} />;
    case "curve":
      return <Curve x={b.x} y={b.y} points={b.points} until={b.until} />;
    case "steps":
      return <Steps steps={b.steps} />;
    case "rows":
      return <Rows rows={b.rows} />;
    case "cycle":
      return <Cycle items={b.items} />;
    case "annotated":
      return <Annotated shot={b.shot} marks={b.marks} />;
    case "palette":
      return <Palette colors={b.colors} />;
    case "timing":
      return <Timing length={b.length} rows={b.rows} clip={b.clip} />;
    case "cast":
      return <Cast people={b.people} />;
    case "bars":
      return <Bars bars={b.bars} />;
    case "voices":
      return <Voices good={b.good} bad={b.bad} />;
    case "shots":
      return <Shots items={b.items} />;
    case "clips":
      return <Clips items={b.items} />;
  }
}
