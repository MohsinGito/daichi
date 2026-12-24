import type { TreeNode } from "@daichi/kit/messages";
import type { ReactNode } from "react";
import { dragRef, spotRef } from "@/data/attach";
import { useCan } from "@/data/engine";
import type { Device } from "@/generated/Device";
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  InspectorSection,
  PropGrid,
  PropLabel,
} from "@/kit";
import { AlertTriangle, Box, ExternalLink, Sparkles } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { pathOf, refOfFile, type Session } from "../link";
import { refOfNode } from "../refs";
import { CodeValues } from "./CodeValues";
import { ContentValues } from "./ContentValues";
import { inText } from "./model";
import { lineOf, nameOf, placeOf } from "./site";
import { useAsk } from "./useSite";

/**
 * The one inspector: the selected thing's values, wherever it was made and in which view it was
 * picked. From a content file they are the file's; from code they are the running game's, and
 * written into the code. What Daichi can't write is text.
 */
export function Inspector({
  session,
  node,
  device,
  playing = false,
  onOpenRef,
}: {
  session: Session | undefined;
  node: TreeNode | undefined;
  device: Device | undefined;
  /** In the running game: also where it is on screen, and the game's live numbers. */
  playing?: boolean;
  /** Opens a content file in Scene view, with this thing selected. */
  onOpenRef: (ref: string, nodeId?: string) => void;
}) {
  const live = playing ? Object.entries(session?.watches ?? {}) : [];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      {session && node ? (
        <Thing
          key={node.id}
          session={session}
          node={node}
          device={device}
          playing={playing}
          onOpenRef={onOpenRef}
        />
      ) : (
        <Nothing playing={playing} up={!!session?.connected} />
      )}
      {live.length > 0 ? (
        <InspectorSection title="Game state">
          <PropGrid>
            {live.map(([name, w]) => (
              <span key={name} className="contents">
                <PropLabel title={name}>{name}</PropLabel>
                <output className="selectable truncate font-mono text-xs text-fg">
                  {inText(w.value, w.unit ? { unit: ` ${w.unit}` } : {})}
                </output>
              </span>
            ))}
          </PropGrid>
        </InspectorSection>
      ) : null}
    </div>
  );
}

function Nothing({ playing, up }: { playing: boolean; up: boolean }) {
  const can = useCan();
  if (playing && !can("pick")) return null;
  return (
    <EmptyState compact title="Nothing picked">
      {!playing
        ? "Click a thing in the picture or in the list to see its values."
        : up
          ? "Press Pick over the game, then click a thing in it to see its values."
          : "Play the game, press Pick over it, then click a thing in it to see its values."}
    </EmptyState>
  );
}

function Thing({
  session,
  node,
  device,
  playing,
  onOpenRef,
}: {
  session: Session;
  node: TreeNode;
  device: Device | undefined;
  playing: boolean;
  onOpenRef: (ref: string, nodeId?: string) => void;
}) {
  const ask = useAsk();
  const { source } = node;
  const name = nameOf(node);
  const ref = refOfNode(source);
  const line = lineOf(node);
  const place = placeOf(node);
  const file =
    "file" in source ? pathOf(source.file) : (line?.replace(/:\d+$/, "") ?? place?.split("#")[0]);
  const spot =
    "file" in source
      ? source.pointer
        ? spotRef(pathOf(source.file), source.pointer)
        : `file:${pathOf(source.file)}`
      : line && spotRef(line.replace(/:\d+:\d+$/, ""), Number(/:(\d+):\d+$/.exec(line)?.[1]));
  const opens = "file" in source ? refOfFile(source.file) : undefined;
  const checks = session.lint.filter((l) => l.node === node.id);
  const rect = session.rects[node.id];
  // Each heading drags the thing into Ask Agent, with what it is about.
  const head = (title: string): ReactNode => (
    <span {...dragRef(ref, `${name} · ${title}`)}>{title}</span>
  );
  return (
    <>
      <div
        {...dragRef(ref, name)}
        className="flex items-center gap-2 border-b border-line px-2.5 py-2.5"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-[var(--radius-control)] border border-line-2 bg-surface-2 text-muted">
          <Box aria-hidden className="size-3.5" />
        </span>
        <div className="grid min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-fg">{name}</span>
            {node.visible ? null : <Badge>hidden</Badge>}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-2xs text-faint">
            <span className="shrink-0">{node.type}</span>
            {file ? (
              <>
                <span aria-hidden>·</span>
                <code
                  {...(spot ? dragRef(spot, name) : {})}
                  title={"file" in source ? `${file}${source.pointer}` : (line ?? place)}
                  className="selectable truncate font-mono"
                >
                  {file.split("/").at(-1)}
                </code>
              </>
            ) : null}
          </span>
        </div>
        {playing && opens ? (
          <IconButton
            size="sm"
            icon={ExternalLink}
            label="Open in Scene"
            onClick={() => onOpenRef(opens, node.id)}
          />
        ) : null}
        <IconButton
          size="sm"
          icon={Sparkles}
          label="Ask the agent to change it"
          onClick={() => {
            const at = line ?? place;
            ask(`Change ${name} (${node.type}${at ? `, made in ${at}` : ""}): `);
          }}
        />
      </div>
      {checks.length > 0 ? (
        <div className="grid gap-2 border-b border-line p-2.5">
          {checks.map((c) => (
            <div
              key={`${c.code}-${c.message}`}
              {...dragRef(ref, `${name}: ${c.code}`)}
              className="grid justify-items-start gap-1"
            >
              <p className="flex items-start gap-1.5 text-xs text-fg">
                <AlertTriangle
                  aria-hidden
                  className={cn(
                    "mt-px size-3.5 shrink-0",
                    c.severity === "error" ? "text-bad" : "text-warn",
                  )}
                />
                {c.message}
              </p>
              <Button
                size="sm"
                variant="ghost"
                icon={Sparkles}
                onClick={() => ask(`Fix this problem on ${name} (${c.code}): ${c.message}`)}
              >
                Ask the agent to fix it
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      {node.type === "site" ? (
        <p className="p-2.5 text-xs text-muted">
          One line of code makes all of these. Open it in the list and click one to see its values.
        </p>
      ) : "file" in source ? (
        <ContentValues
          session={session}
          node={node}
          source={source}
          device={device}
          head={head}
          onOpenRef={onOpenRef}
        />
      ) : (
        <CodeValues session={session} node={node} head={head} />
      )}
      {playing && rect ? (
        <InspectorSection title={head("On screen now")}>
          <PropGrid>
            <PropLabel>Position</PropLabel>
            <output className="font-mono text-xs text-fg">
              {Math.round(rect.x)}, {Math.round(rect.y)} px
            </output>
            <PropLabel>Size</PropLabel>
            <output className="font-mono text-xs text-fg">
              {Math.round(rect.w)} × {Math.round(rect.h)} px
            </output>
          </PropGrid>
        </InspectorSection>
      ) : null}
    </>
  );
}
