import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { dragRef } from "@/data/attach";
import { rpc, useSocketStatus } from "@/data/core";
import { useProjectId } from "@/data/project";
import { useRpc } from "@/data/queries";
import type { ItemKind } from "@/generated/ItemKind";
import type { StudyItem } from "@/generated/StudyItem";
import type { StudyItemsParams } from "@/generated/StudyItemsParams";
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  IconButton,
  Markdown,
  Skeleton,
  stripFrontmatter,
  Table,
  Td,
  Tr,
} from "@/kit";
import { MaximizeIcon, PlayIcon, XIcon } from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { fileDoc, SaveAs } from "@/saveas";
import { ReferenceThumb } from "../../characters/reference/ReferenceThumb";
import { ReferenceView } from "../../characters/reference/ReferenceView";
import { bytes, isClip, isPicture, KINDS, useLightbox } from "../model";
import { Pic } from "../parts";
import { dragOf, searchOf } from "./model";

/** Rows of a table shown (the core sends 200 at most). */
const TABLE_ROWS = 200;

/**
 * The open thing, on the side. Found by asking for its kind with the words of its id (its name)
 * and keeping the one whose id matches, so it opens from a link even when its page isn't loaded.
 */
export function ItemPanel({
  game,
  kind,
  id,
  stamp,
  onClose,
}: {
  game: string;
  kind: ItemKind;
  id: string;
  stamp: number;
  onClose: () => void;
}) {
  const project = useProjectId();
  const live = useSocketStatus() === "open";
  const params: StudyItemsParams | null = project
    ? { project, game, kind, q: searchOf(id), limit: 1000 }
    : null;
  const found = useQuery({
    queryKey: ["study.items", params, stamp],
    queryFn: () => rpc("study.items", params as StudyItemsParams),
    enabled: params !== null && live,
    staleTime: 2_000,
  });
  const item = found.data?.items.find((i) => i.id === id);
  return (
    <aside className="flex w-[380px] shrink-0 flex-col border-l border-line bg-surface">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line pr-2 pl-4">
        <span className="min-w-0 flex-1 truncate text-md font-semibold text-fg" title={item?.title}>
          {item?.title ?? ""}
        </span>
        <IconButton icon={XIcon} label="Close" size="sm" onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {item && project ? (
          <Body key={item.id} item={item} game={game} project={project} />
        ) : found.data || found.isError ? (
          <EmptyState title="Not here any more" compact>
            The study may have moved or removed it. Pick another one from the list.
          </EmptyState>
        ) : (
          <Skeleton lines={5} />
        )}
      </div>
    </aside>
  );
}

function Body({ item, game, project }: { item: StudyItem; game: string; project: string }) {
  const show = useLightbox((s) => s.show);
  const [playing, setPlaying] = useState(false);
  const rigs = useRpc("anim.references", item.rig ? { project } : null);
  const rig = rigs.data?.find((r) => r.source === item.part && r.name === item.rig);
  const drag = dragOf(item, game);
  const path = item.path;
  const big =
    item.picture && isPicture(item.picture) ? item.picture : path && isClip(path) ? path : null;
  const tags = Object.entries(item.tags);

  return (
    <div className="grid gap-4 p-4">
      {item.picture ? (
        <button
          type="button"
          onClick={() => big && show(big, item.title)}
          {...(drag ? dragRef(drag, item.title) : {})}
          className="grid min-h-48 place-items-center overflow-hidden rounded-[var(--radius-card)] border border-line bg-bg-2"
        >
          <Pic
            path={item.picture}
            small={!isPicture(item.picture)}
            alt={item.title}
            className="max-h-[420px] max-w-full object-contain"
          />
        </button>
      ) : path && isClip(path) ? (
        // biome-ignore lint/a11y/useMediaCaption: game footage has no captions
        <video
          src={fileUrl(project, path)}
          controls
          preload="metadata"
          className="w-full rounded-[var(--radius-card)] bg-bg-2"
        />
      ) : item.kind === "sound" && path ? (
        // biome-ignore lint/a11y/useMediaCaption: game sounds have no captions
        <audio src={fileUrl(project, path)} controls preload="metadata" className="w-full" />
      ) : rig ? (
        <span
          {...(drag ? dragRef(drag, item.title) : {})}
          className="relative grid aspect-square place-items-center overflow-hidden rounded-[var(--radius-card)] border border-line bg-bg-2"
        >
          <ReferenceThumb rig={rig} />
        </span>
      ) : null}

      {big || rig ? (
        <div className="flex flex-wrap gap-2">
          {big ? (
            <Button size="sm" icon={MaximizeIcon} onClick={() => show(big, item.title)}>
              Open big
            </Button>
          ) : null}
          {rig ? (
            <Button size="sm" icon={PlayIcon} onClick={() => setPlaying(true)}>
              Play its moves
            </Button>
          ) : null}
        </div>
      ) : null}

      {item.sub ? <p className="text-base text-muted">{item.sub}</p> : null}

      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {tags.map(([k, v]) => (
            <Badge key={k} title={k}>
              <span className="text-faint">{k}</span> {v}
            </Badge>
          ))}
        </div>
      ) : null}

      <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-faint">Kind</dt>
        <dd className="text-fg capitalize">{KINDS.find((k) => k.kind === item.kind)?.one}</dd>
        {item.group ? (
          <>
            <dt className="text-faint">In</dt>
            <dd className="break-words text-fg">{item.group}</dd>
          </>
        ) : null}
        {item.bytes != null ? (
          <>
            <dt className="text-faint">Size</dt>
            <dd className="text-fg tabular-nums">{bytes(item.bytes)}</dd>
          </>
        ) : null}
        {path ? (
          <>
            <dt className="text-faint">File</dt>
            <dd className="selectable font-mono text-xs break-all text-muted">{path}</dd>
          </>
        ) : null}
      </dl>

      {item.kind === "doc" && path ? (
        <>
          <span className="justify-self-start">
            <SaveAs doc={studyDoc(project, path, item.title)} />
          </span>
          <DocText project={project} path={path} />
        </>
      ) : null}
      {item.kind === "table" ? <TableRows project={project} item={item} /> : null}

      {rig ? (
        <Dialog
          open={playing}
          onOpenChange={setPlaying}
          title={item.title}
          className="top-[6vh] h-[86vh] max-h-[86vh] w-[min(1100px,94vw)]"
        >
          <div className="flex h-full min-h-0 flex-col">
            <ReferenceView reference={rig} />
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

/** The doc for Save as: markdown as it is, anything else as the plain lines it shows as. */
function studyDoc(project: string, path: string, title: string) {
  const doc = fileDoc(project, path, title);
  if (path.toLowerCase().endsWith(".md")) return doc;
  return { ...doc, read: async () => `~~~~~~~~\n${await doc.read()}\n~~~~~~~~` };
}

/** A doc's text: markdown read as a page, anything else as it is. */
function DocText({ project, path }: { project: string; path: string }) {
  const file = useRpc("file.read", { project, path });
  if (file.isError) {
    return (
      <EmptyState title="Couldn't read it" compact>
        {file.error.message}
      </EmptyState>
    );
  }
  if (!file.data) return <Skeleton lines={6} className="p-0" />;
  if (path.toLowerCase().endsWith(".md")) {
    return <Markdown dense>{stripFrontmatter(file.data.text)}</Markdown>;
  }
  return (
    <pre
      className={
        path.toLowerCase().endsWith(".csv")
          ? "selectable max-h-[60vh] overflow-auto rounded-[var(--radius-card)] bg-bg-2 p-3 font-mono text-xs whitespace-pre text-muted"
          : "selectable max-h-[60vh] overflow-auto rounded-[var(--radius-card)] bg-bg-2 p-3 font-mono text-xs whitespace-pre-wrap text-muted"
      }
    >
      {file.data.text}
    </pre>
  );
}

/** A decoded table's first rows. */
function TableRows({ project, item }: { project: string; item: StudyItem }) {
  const table = useRpc("intake.table", {
    project,
    source: item.part,
    table: item.title,
    limit: TABLE_ROWS,
  });
  if (table.isError) {
    return (
      <EmptyState title="Couldn't read this table" compact>
        {table.error.message}
      </EmptyState>
    );
  }
  if (!table.data) return <Skeleton lines={6} className="p-0" />;
  const { columns, rows } = table.data;
  return (
    <div className="grid gap-1.5">
      <div className="max-h-[60vh] overflow-auto rounded-[var(--radius-card)] border border-line">
        <Table head={columns} className="w-max min-w-full">
          {rows.map((row, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional
            <Tr key={i}>
              {row.map((cell, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: columns are positional
                <Td key={j} title={text(cell)} className="max-w-60">
                  {text(cell)}
                </Td>
              ))}
            </Tr>
          ))}
        </Table>
      </div>
      {rows.length >= TABLE_ROWS ? (
        <p className="text-xs text-faint">The first {rows.length} rows.</p>
      ) : null}
    </div>
  );
}

function text(cell: unknown): string {
  if (cell == null) return "";
  return typeof cell === "object" ? JSON.stringify(cell) : String(cell);
}
