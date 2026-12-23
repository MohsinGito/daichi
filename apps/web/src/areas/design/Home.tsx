import { keepPreviousData } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { dragRef } from "@/data/attach";
import { rpc } from "@/data/core";
import {
  useDesign,
  useDirection,
  useDocs,
  useProject,
  useProjectId,
  useReleases,
} from "@/data/project";
import { useRpc } from "@/data/queries";
import { runJob } from "@/dock/ask";
import type { DocEntry } from "@/generated/DocEntry";
import type { Release } from "@/generated/Release";
import {
  AreaBar,
  Button,
  ContextMenu,
  Dialog,
  Input,
  SearchInput,
  Segmented,
  Skeleton,
} from "@/kit";
import { LayoutGrid, Mic, Pencil, Plus, ScrollText, Sparkles } from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { NewDot } from "@/news";
import { fileDoc, saveAsItems } from "@/saveas";
import { useApp } from "@/stores/app";
import { BringBar } from "../directions/Top";
import { matches } from "../game/NavGroups";
import { DesignTop } from "./DesignArea";
import { drawMyGame, StateChip, sketch } from "./DocView";
import { type DocState, docId, docPath, docState, MAIN } from "./model";

/** Cards each folder shows on All. */
const ON_ALL = 4;
const ALL = "all";
/** The folder key of docs loose in `docs/` (decisions, world…), shown as "The game". */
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
 * Design's home (`#/design`, a folder at `#/design/docs/<folder>`): the main design and the rules
 * first, then every doc as a card, a tab per folder, and a search over their names and words. A
 * card opens its doc in a tab of its own.
 */
export function Home({ folder }: { folder: string | undefined }) {
  const docs = useDocs();
  const releases = useReleases()?.releases;
  const navigate = useApp((s) => s.navigate);
  const [query, setQuery] = useState("");
  const [making, setMaking] = useState(false);
  const said = useSaid(query.trim());
  const find = query.trim();
  const shown = (list: DocEntry[]) =>
    find ? list.filter((d) => matches(find, d.title, d.id) || said.has(d.id)) : list;
  const folders = byFolder(docs ?? []);
  const open = folders.find((f) => f.key === folder);
  const count = (list: DocEntry[]) => shown(list).length;
  const onFolder = (f: string | undefined) => navigate("design", f ? ["docs", f] : []);
  const onOpen = (id: string) => navigate("design", docPath(id));
  // The main design has its own card above the folders.
  const pinned = !open && !find;
  const own = (f: Folder) => shown(pinned ? f.docs.filter((d) => d.id !== MAIN) : f.docs);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <DesignTop />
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
          docs && docs.length > 0 ? (
            <Segmented<string>
              size="sm"
              label="Doc folders"
              value={open?.key ?? ALL}
              onChange={(key) => onFolder(key === ALL ? undefined : key)}
              options={[
                { value: ALL, label: counted("All", count(docs)) },
                ...folders.map((f) => ({ value: f.key, label: counted(f.label, count(f.docs)) })),
              ]}
            />
          ) : null
        }
        actions={
          <Button size="sm" icon={Plus} onClick={() => setMaking(true)}>
            New doc
          </Button>
        }
      />
      <main className="@container min-h-0 min-w-0 flex-1 overflow-auto">
        <div className="mx-auto grid w-full max-w-[1120px] gap-7 px-7 pt-5 pb-10 @max-[560px]:px-3.5">
          {!docs ? (
            <Skeleton lines={6} />
          ) : (
            <>
              {pinned ? <Pins main={docs.find((d) => d.id === MAIN)} releases={releases} /> : null}
              {open ? (
                <DocGrid docs={own(open)} releases={releases} onOpen={onOpen} />
              ) : (
                folders.map((f) => {
                  const list = own(f);
                  if (list.length === 0) return null;
                  return (
                    <section key={f.key} className="grid gap-3">
                      <h2 className="flex items-baseline gap-2 text-sm font-semibold">
                        {f.label} <Count n={list.length} />
                        {find || list.length <= ON_ALL ? null : (
                          <button
                            type="button"
                            className="ml-auto text-xs font-medium text-muted hover:text-fg"
                            onClick={() => onFolder(f.key)}
                          >
                            All {list.length}
                          </button>
                        )}
                      </h2>
                      <DocGrid
                        docs={find ? list : list.slice(0, ON_ALL)}
                        releases={releases}
                        onOpen={onOpen}
                      />
                    </section>
                  );
                })
              )}
              {find && count(docs) === 0 ? (
                <p className="text-center text-sm text-faint">
                  No doc says “{find}”. Try fewer or shorter words.
                </p>
              ) : null}
            </>
          )}
        </div>
      </main>
      <BringBar placeholder="Tell the agent about your game, or drop a doc, a sketch or a link…" />
      <NewDoc open={making} onOpenChange={setMaking} taken={(docs ?? []).map((d) => d.id)} />
    </div>
  );
}

/** The main design and the rules, side by side above every other doc. */
function Pins({
  main,
  releases,
}: {
  main: DocEntry | undefined;
  releases: readonly Release[] | undefined;
}) {
  return (
    <div className="grid gap-3.5 @min-[720px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      {main ? <MainCard doc={main} state={docState(main, releases)} /> : <NoMain />}
      <RulesCard />
    </div>
  );
}

/** The main design as a big card: the game's name over its first picture, and its opening words. */
function MainCard({ doc, state }: { doc: DocEntry; state: DocState }) {
  const project = useProjectId();
  const name = useProject()?.config.name;
  const navigate = useApp((s) => s.navigate);
  const card = (
    <button
      type="button"
      {...dragRef(`doc:${doc.id}`, "Main design")}
      onClick={() => navigate("design", docPath(doc.id))}
      className="relative isolate flex min-h-[230px] items-end overflow-hidden rounded-[var(--radius-sheet)] border border-line-2 text-left transition-colors duration-[var(--dur-fast)] hover:border-accent"
    >
      {doc.cover && project ? (
        <img
          src={fileUrl(project, doc.cover)}
          alt=""
          draggable={false}
          className="absolute inset-0 -z-20 size-full object-cover object-[50%_30%]"
        />
      ) : (
        <span aria-hidden className="absolute inset-0 -z-20 bg-surface-2" />
      )}
      <span
        aria-hidden
        className="absolute inset-0 -z-10 bg-linear-to-t from-chrome/95 via-chrome/70 to-chrome/10"
      />
      <span className="grid gap-1.5 p-5">
        <span className="text-xs font-semibold text-accent-2">Main design</span>
        <span className="font-display text-[30px] leading-tight font-bold text-fg">
          {name ?? doc.title}
        </span>
        {doc.intro ? (
          <span className="line-clamp-2 max-w-[60ch] text-sm text-muted">{doc.intro}</span>
        ) : null}
        <StateChip state={state} />
      </span>
    </button>
  );
  return project ? (
    <ContextMenu items={saveAsItems(fileDoc(project, doc.path, "Main design"))}>{card}</ContextMenu>
  ) : (
    card
  );
}

/** No main design yet: draw the game, or talk it through. */
function NoMain() {
  const project = useProjectId();
  const design = useDesign();
  const name = useProject()?.config.name;
  const navigate = useApp((s) => s.navigate);
  return (
    <div className="grid content-end gap-2 rounded-[var(--radius-sheet)] border border-dashed border-line-2 bg-surface p-5">
      <span className="text-xs font-semibold text-accent-2">Main design</span>
      <span className="font-display text-[26px] leading-tight font-bold text-fg">
        {name ?? "Your game"}
      </span>
      <span className="max-w-[60ch] text-sm text-muted">
        Your game on one page: what it is, who it's for and what makes it fun. Draw it on the board,
        or talk it through.
      </span>
      <span className="mt-1 flex flex-wrap gap-2">
        <Button
          variant="iris"
          icon={LayoutGrid}
          onClick={() => {
            void drawMyGame(project, design);
            navigate("design", docPath(MAIN, "board"));
          }}
        >
          Draw my game
        </Button>
        <Button icon={Mic} onClick={interview}>
          Interview me
        </Button>
      </span>
    </div>
  );
}

function interview() {
  void runJob({
    section: "game",
    job: "interview",
    title: "Interview me",
    task: "Ask me short questions, one at a time. Draft docs/brief.md (the main design) and the docs it links from my answers; leave them as draft.",
    ask: "Anything to start from? (a one-line pitch, a reference game, what you already know)",
  });
}

/** The rules every agent reads, by name; opens them in a tab. */
function RulesCard() {
  const rules = useDirection()?.cards.filter((c) => c.rule);
  const navigate = useApp((s) => s.navigate);
  return (
    <button
      type="button"
      onClick={() => navigate("design", ["rules"])}
      className="flex flex-col gap-2.5 rounded-[var(--radius-sheet)] border border-line bg-surface p-4 text-left transition-colors duration-[var(--dur-fast)] hover:border-line-2"
    >
      <span className="flex items-center gap-2 text-md font-semibold text-fg">
        <ScrollText className="size-4 text-muted" />
        Rules
      </span>
      <span className="text-sm text-muted">
        Short, and read by every agent, whatever it works on.
      </span>
      <span className="grid gap-1.5">
        {(rules ?? []).map((r) => (
          <span
            key={r.id}
            className="truncate rounded-[var(--radius-control)] bg-surface-2 px-2.5 py-1.5 text-sm text-fg"
          >
            {r.title}
          </span>
        ))}
      </span>
    </button>
  );
}

/** A new doc: written by the user, by an agent, or sketched on the board first. */
function NewDoc({
  open,
  onOpenChange,
  taken,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taken: string[];
}) {
  const project = useProjectId();
  const navigate = useApp((s) => s.navigate);
  const [name, setName] = useState("");
  const id = docId(name);
  const ok = !!id && !taken.includes(id);
  const done = () => {
    onOpenChange(false);
    setName("");
  };
  const write = async () => {
    if (!project || !ok) return;
    try {
      await rpc("doc.save", {
        project,
        path: `docs/${id}.md`,
        text: `---\nstatus: draft\n---\n# ${name.trim()}\n`,
      });
      done();
      navigate("design", docPath(id));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const ask = () => {
    void runJob({
      section: "game",
      job: "write",
      title: `Write: ${name.trim()}`,
      task: `Write a new doc, \`docs/${id}.md\` (\`status: draft\`), about "${name.trim()}". Link it from the main design (\`docs/brief.md\`) and ask me what you can't settle.`,
    });
    done();
  };
  const board = () => {
    void sketch(
      project,
      `"${name.trim()}", a new part of the game (its doc will be \`docs/${id}.md\`)`,
    );
    done();
    navigate("design", docPath(MAIN, "board"));
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="A new doc"
      footer={
        <>
          <Button icon={LayoutGrid} disabled={!ok} onClick={board}>
            Sketch it on the board first
          </Button>
          <Button icon={Sparkles} disabled={!ok} onClick={ask}>
            Ask the agent
          </Button>
          <Button variant="primary" icon={Pencil} disabled={!ok} onClick={() => void write()}>
            Write it myself
          </Button>
        </>
      }
    >
      <div className="p-4">
        <Input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && ok) void write();
          }}
          placeholder="Guild, Daily reward, Boss fights…"
        />
        {id && taken.includes(id) ? (
          <p className="mt-2 text-xs text-faint">A doc by this name is already here.</p>
        ) : null}
      </div>
    </Dialog>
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

function DocGrid({
  docs,
  releases,
  onOpen,
}: {
  docs: DocEntry[];
  releases: readonly Release[] | undefined;
  onOpen: (id: string) => void;
}) {
  if (docs.length === 0) return null;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3.5">
      {docs.map((d) => (
        <DocCard key={d.id} doc={d} state={docState(d, releases)} onOpen={onOpen} />
      ))}
    </div>
  );
}

/** A doc as a card: its first picture (or its opening words, as a small page), name and state. */
function DocCard({
  doc,
  state,
  onOpen,
}: {
  doc: DocEntry;
  state: DocState;
  onOpen: (id: string) => void;
}) {
  const project = useProjectId();
  const card = (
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
          <StateChip state={state} /> · {doc.words.toLocaleString()} words
        </span>
      </div>
    </button>
  );
  return project ? (
    <ContextMenu items={saveAsItems(fileDoc(project, doc.path, doc.title))}>{card}</ContextMenu>
  ) : (
    card
  );
}
