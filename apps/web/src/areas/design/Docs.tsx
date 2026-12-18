import { keepPreviousData } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { dragRef } from "@/data/attach";
import { useDocs, useProjectId } from "@/data/project";
import { useRpc } from "@/data/queries";
import type { DocEntry } from "@/generated/DocEntry";
import { AreaBar, SearchInput, Segmented, Skeleton } from "@/kit";
import { fileUrl } from "@/lib/core";
import { cn } from "@/lib/utils";
import { NewDot } from "@/news";
import { matches } from "../game/NavGroups";

/** Cards each folder shows on All. */
const ON_ALL = 4;
const ALL = "all";
/** The folder key of docs loose in `docs/` (brief, decisions…), shown as "The game". */
const LOOSE = "_";

/** Folders in the order a reader wants them; others follow by name, notes last. */
const ORDER = [LOOSE, "gdd", "world", "features", "content", "economy"];
const rank = (key: string) => {
  const i = ORDER.indexOf(key);
  return i >= 0 ? i : key === "notes" ? 99 : 50;
};

/** A folder's name as a heading: `world-and-story` → `World and story`, `gdd` → `GDD`. */
function folderLabel(key: string): string {
  if (key === LOOSE) return "The game";
  if (key === "gdd") return "GDD";
  const words = key.replace(/[-_]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

type Folder = { key: string; label: string; docs: DocEntry[] };

/** Every doc by its folder (loose docs first, as "The game"), each folder's docs by title. */
export function byFolder(docs: DocEntry[]): Folder[] {
  const groups = new Map<string, DocEntry[]>();
  for (const d of docs) {
    const key = d.id.includes("/") ? (d.id.split("/")[0] ?? LOOSE) : LOOSE;
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([key, list]) => ({
      key,
      label: folderLabel(key),
      docs: key === LOOSE ? list : [...list].sort((a, b) => a.title.localeCompare(b.title)),
    }));
}

/**
 * Design › Docs (`#/design/docs`, a folder at `#/design/docs/<folder>`): the game's docs as
 * cards, a tab per folder, and a search over their names and words, the way Directions shows its
 * recipes. A card opens its doc in a tab of its own.
 */
export function Docs({
  folder,
  onFolder,
  onOpen,
}: {
  folder: string | undefined;
  onFolder: (folder: string | undefined) => void;
  onOpen: (id: string) => void;
}) {
  const docs = useDocs();
  const [query, setQuery] = useState("");
  const said = useSaid(query.trim());
  const find = query.trim();
  const shown = (list: DocEntry[]) =>
    find ? list.filter((d) => matches(find, d.title, d.id) || said.has(d.id)) : list;
  const folders = byFolder(docs ?? []);
  const open = folders.find((f) => f.key === folder);
  const count = (list: DocEntry[]) => shown(list).length;

  return (
    <>
      <AreaBar
        search={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Find in docs"
            className="w-52"
          />
        }
        tabs={
          <Segmented<string>
            size="sm"
            label="Doc folders"
            value={open?.key ?? ALL}
            onChange={(key) => onFolder(key === ALL ? undefined : key)}
            options={[
              { value: ALL, label: counted("All", count(docs ?? [])) },
              ...folders.map((f) => ({ value: f.key, label: counted(f.label, count(f.docs)) })),
            ]}
          />
        }
      />
      <main className="min-h-0 min-w-0 flex-1 overflow-auto">
        <div className="mx-auto grid w-full max-w-[1120px] gap-6 px-7 pt-5 pb-10">
          {!docs ? (
            <Skeleton lines={6} />
          ) : docs.length === 0 ? (
            <p className="text-center text-sm text-faint">
              No docs yet. The design agent writes them from the game board.
            </p>
          ) : open ? (
            <DocGrid docs={shown(open.docs)} onOpen={onOpen} />
          ) : (
            folders.map((f) => {
              const own = shown(f.docs);
              if (own.length === 0) return null;
              return (
                <section key={f.key} className="grid gap-3">
                  <h2 className="flex items-baseline gap-2 text-sm font-semibold">
                    {f.label} <Count n={own.length} />
                    <button
                      type="button"
                      className="ml-auto text-xs font-medium text-muted hover:text-fg"
                      onClick={() => onFolder(f.key)}
                    >
                      Open {f.label}
                    </button>
                  </h2>
                  <DocGrid docs={find ? own : own.slice(0, ON_ALL)} onOpen={onOpen} />
                </section>
              );
            })
          )}
          {docs && find && count(docs) === 0 ? (
            <p className="text-center text-sm text-faint">
              No doc says “{find}”. Try fewer or shorter words.
            </p>
          ) : null}
        </div>
      </main>
    </>
  );
}

/** The docs whose words hold every word searched for (`docs.search`), by id. */
function useSaid(query: string): Set<string> {
  const project = useProjectId();
  const [debounced, setDebounced] = useState(query);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 200);
    return () => clearTimeout(t);
  }, [query]);
  const hits = useRpc("docs.search", project && debounced ? { project, query: debounced } : null, {
    placeholderData: keepPreviousData,
  });
  return new Set(query ? (hits.data ?? []).map((h) => h.id) : []);
}

function Count({ n }: { n: number }) {
  return n ? <span className="text-faint tabular-nums">{n}</span> : null;
}

function counted(label: string, n: number): ReactNode {
  return (
    <>
      {label}
      <Count n={n} />
    </>
  );
}

function DocGrid({ docs, onOpen }: { docs: DocEntry[]; onOpen: (id: string) => void }) {
  if (docs.length === 0) return null;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3.5">
      {docs.map((d) => (
        <DocCard key={d.id} doc={d} onOpen={onOpen} />
      ))}
    </div>
  );
}

/** A doc as a card: its first picture (or its opening words, as a small page), name and state. */
function DocCard({ doc, onOpen }: { doc: DocEntry; onOpen: (id: string) => void }) {
  const project = useProjectId();
  const decisions = doc.id === "decisions";
  const decided = doc.status === "decided";
  return (
    <button
      type="button"
      // Dragged into an agent chat, the doc goes in as itself.
      {...dragRef(`doc:${doc.id}`, doc.title)}
      onClick={() => onOpen(doc.id)}
      title={doc.id}
      className="flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface text-left transition-colors duration-[var(--dur-fast)] hover:border-line-2"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-bg-2">
        {doc.cover && project ? (
          <img
            src={fileUrl(project, doc.cover)}
            alt=""
            loading="lazy"
            draggable={false}
            className="size-full object-cover"
          />
        ) : (
          <div className="absolute inset-x-4 top-3 bottom-0 overflow-hidden rounded-t-[var(--radius-control)] border border-b-0 border-line bg-surface px-3 pt-2.5">
            <p className="truncate text-2xs font-semibold text-fg">{doc.title}</p>
            <p className="mt-1 line-clamp-5 text-2xs text-muted">{doc.intro}</p>
          </div>
        )}
      </div>
      <div className="grid gap-0.5 px-3 pt-2 pb-2.5">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-fg">
          <span className="truncate">{doc.title}</span>
          <NewDot kind="doc" id={doc.id} className="shrink-0" />
        </span>
        <span className="flex items-center gap-1.5 truncate text-xs text-faint">
          {decisions ? null : (
            <span
              aria-hidden
              className={cn(
                "inline-block size-[7px] shrink-0 rounded-full",
                decided ? "bg-ok" : "border-[1.5px] border-warn",
              )}
            />
          )}
          {decisions ? "Decisions" : decided ? "Decided" : "Draft"} · {doc.words.toLocaleString()}{" "}
          words
        </span>
      </div>
    </button>
  );
}
