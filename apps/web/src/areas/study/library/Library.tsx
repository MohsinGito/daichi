import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { dragRef } from "@/data/attach";
import { rpc, useSocketStatus } from "@/data/core";
import { useProjectId } from "@/data/project";
import { useRpc } from "@/data/queries";
import type { ItemKind } from "@/generated/ItemKind";
import type { ReferenceRig } from "@/generated/ReferenceRig";
import type { StudyItem } from "@/generated/StudyItem";
import type { StudyItemsParams } from "@/generated/StudyItemsParams";
import {
  Button,
  EmptyState,
  type Option,
  SearchInput,
  Segmented,
  Skeleton,
  Spinner,
  Tabs,
  VirtualGrid,
  VirtualList,
} from "@/kit";
import {
  CharactersIcon,
  CheckIcon,
  FileTextIcon,
  FilmIcon,
  GaugeIcon,
  type IconType,
  ImageIcon,
  MusicIcon,
  SmartphoneIcon,
  TableIcon,
} from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { ReferenceThumb } from "../../characters/reference/ReferenceThumb";
import { allPath, bytes, countOf, KINDS } from "../model";
import { Pic } from "../parts";
import { ItemPanel } from "./ItemPanel";
import {
  dragOf,
  type FacetRow,
  type Filters,
  facetRows,
  groupKey,
  headOf,
  isRow,
  PAGE,
  shortPath,
  toggle,
} from "./model";

type Size = "s" | "m" | "l";
const SIZES: Option<Size>[] = [
  { value: "s", label: "S" },
  { value: "m", label: "M" },
  { value: "l", label: "L" },
];
const TILE: Record<Size, number> = { s: 96, m: 140, l: 210 };
/** A tile's height for its width: a square picture and its name. */
const tileHeight = (w: number) => w + 30;

const KIND_ICON: Record<ItemKind, IconType> = {
  character: CharactersIcon,
  screen: SmartphoneIcon,
  art: ImageIcon,
  clip: FilmIcon,
  sound: MusicIcon,
  doc: FileTextIcon,
  table: TableIcon,
  timing: GaugeIcon,
};

/**
 * Everything a studied game has (`#/study/game/<game>/all[/<kind>[/<item>]]`): kinds across the
 * top, words and tags to narrow it, the things in groups, and the open one on the side.
 */
export function Library({
  game,
  kind,
  item,
  stamp,
}: {
  game: string;
  kind?: ItemKind | undefined;
  item?: string | undefined;
  /** When the game's catalog was built: a new one reads again. */
  stamp: number;
}) {
  const project = useProjectId();
  const live = useSocketStatus() === "open";
  const navigate = useApp((s) => s.navigate);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 200);
    return () => clearTimeout(t);
  }, [text]);
  // Tags belong to a kind: another kind starts with none picked.
  const [picked, setPicked] = useState<{ kind?: ItemKind | undefined; filters: Filters }>({
    filters: {},
  });
  const filters = picked.kind === kind ? picked.filters : {};
  const setFilters = (next: Filters) => setPicked({ kind, filters: next });
  const filtered = Object.keys(filters).length > 0;
  const [size, setSize] = useState<Size>("m");
  /** Tags shown with every value. */
  const [whole, setWhole] = useState<ReadonlySet<string>>(new Set());

  const params: StudyItemsParams | null = project
    ? {
        project,
        game,
        ...(kind ? { kind } : {}),
        ...(q ? { q } : {}),
        ...(filtered ? { filters } : {}),
      }
    : null;
  const list = useInfiniteQuery({
    queryKey: ["study.items", params, stamp],
    queryFn: ({ pageParam }) =>
      rpc("study.items", { ...(params as StudyItemsParams), offset: pageParam, limit: PAGE }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? loaded : undefined;
    },
    enabled: params !== null && live,
    placeholderData: keepPreviousData,
    staleTime: 2_000,
  });
  const first = list.data?.pages[0];
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  const onEnd = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const rigged = items.some((i) => i.kind === "character" && !i.picture && i.rig);
  const rigs = useRpc("anim.references", project && rigged ? { project } : null);
  const rigOf = (i: StudyItem) =>
    rigs.data?.find((r) => r.source === i.part && r.name === i.rig) ?? null;

  const header = useCallback(
    (i: StudyItem) => {
      const head = headOf(i, !kind);
      return (
        <div className="flex items-baseline gap-2 bg-bg pt-3 pb-2" title={i.group || undefined}>
          <span className="truncate text-base font-semibold text-fg">{head.title}</span>
          {head.note ? <span className="text-xs text-faint">{head.note}</span> : null}
        </div>
      );
    },
    [kind],
  );

  const counts = first?.kinds ?? [];
  const everything = counts.reduce((n, k) => n + k.count, 0);
  const tabs = [
    { value: "all", label: "Everything", badge: everything.toLocaleString() },
    ...KINDS.flatMap((k) => {
      const n = counts.find((c) => c.kind === k.kind)?.count ?? 0;
      return n > 0 || k.kind === kind
        ? [{ value: k.kind as string, label: k.label, badge: n.toLocaleString() }]
        : [];
    }),
  ];
  const total = first?.total ?? 0;
  const show = (i: StudyItem) => navigate("study", allPath(game, i.kind, i.id));
  const clear = () => {
    setText("");
    setQ("");
    setFilters({});
  };

  let body: ReactNode;
  if (list.isError) {
    body = (
      <EmptyState title="Couldn't read this game's things" compact>
        {list.error.message}{" "}
        <button
          type="button"
          className="text-accent hover:underline"
          onClick={() => list.refetch()}
        >
          Try again
        </button>
      </EmptyState>
    );
  } else if (!first) {
    body = <Skeleton lines={6} className="px-5" />;
  } else if (items.length === 0) {
    body =
      q || filtered ? (
        <EmptyState
          title="Nothing matches"
          action={<Button onClick={clear}>Clear the search</Button>}
        >
          Try fewer words, or unpick some filters.
        </EmptyState>
      ) : kind ? (
        <EmptyState
          title={`No ${KINDS.find((k) => k.kind === kind)?.label.toLowerCase()} found`}
          action={<Button onClick={() => navigate("study", allPath(game))}>See everything</Button>}
        >
          The study didn't find any in this game. Everything else it found is one tab over.
        </EmptyState>
      ) : (
        <EmptyState
          title="Nothing found in this game yet"
          action={
            <Button onClick={() => navigate("study", ["game", game])}>Open the game's page</Button>
          }
        >
          Its characters, screens, art and docs show here once the study has read its files.
        </EmptyState>
      );
  } else {
    body = (
      <VirtualGrid
        key={JSON.stringify([kind, q, filters])}
        items={items}
        getKey={(i) => i.id}
        tile={TILE[size]}
        tileHeight={tileHeight}
        gap={8}
        group={groupKey}
        header={header}
        wide={isRow}
        onEnd={onEnd}
        className="px-5 pb-10"
        render={(i) =>
          isRow(i) ? (
            <Line item={i} game={game} selected={i.id === item} onOpen={show} />
          ) : (
            <Tile item={i} game={game} selected={i.id === item} rig={rigOf(i)} onOpen={show} />
          )
        }
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1">
      <aside className="flex w-56 shrink-0 flex-col border-r border-line">
        <Facets
          rows={facetRows(first?.facets ?? [], filters, whole)}
          onToggle={(key, value) => setFilters(toggle(filters, key, value))}
          onClear={(key) => {
            const { [key]: _, ...rest } = filters;
            setFilters(rest);
          }}
          onMore={(key) => {
            const next = new Set(whole);
            if (!next.delete(key)) next.add(key);
            setWhole(next);
          }}
        />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-col gap-1 border-b border-line px-5 pt-3">
          <div className="flex items-center gap-3">
            <SearchInput
              value={text}
              onChange={setText}
              placeholder="Search names, folders and words in all of it"
              className="max-w-md flex-1"
            />
            <span className="flex-1" />
            <Segmented
              size="sm"
              label="Tile size"
              value={size}
              onChange={setSize}
              options={SIZES}
            />
          </div>
          <Tabs
            value={kind ?? "all"}
            onChange={(v) =>
              navigate("study", allPath(game, v === "all" ? undefined : (v as ItemKind)))
            }
            tabs={tabs}
            className="gap-5"
          />
        </div>
        <div className="flex h-9 shrink-0 items-center gap-2 px-5 text-xs text-faint">
          {first ? (
            <span className="tabular-nums">
              {kind ? countOf(total, kind) : `${total.toLocaleString()} things`}
              {q ? ` match “${q}”` : ""}
            </span>
          ) : null}
          {filtered || q ? (
            <button type="button" className="text-accent hover:underline" onClick={clear}>
              Clear
            </button>
          ) : null}
          {list.isFetching ? <Spinner /> : null}
        </div>
        {body}
      </div>
      {item && kind ? (
        <ItemPanel
          game={game}
          kind={kind}
          id={item}
          stamp={stamp}
          onClose={() => navigate("study", allPath(game, kind))}
        />
      ) : null}
    </div>
  );
}

/** The filter column: each tag's values with how many have it. */
function Facets({
  rows,
  onToggle,
  onClear,
  onMore,
}: {
  rows: FacetRow[];
  onToggle: (key: string, value: string) => void;
  onClear: (key: string) => void;
  onMore: (key: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <p className="p-4 text-sm text-faint">
        Search finds anything by its name, its folder or the words inside it. Tags to filter by show
        here when a kind has them.
      </p>
    );
  }
  return (
    <VirtualList
      items={rows}
      rowHeight={28}
      className="px-3 pb-6"
      getKey={(r) => `${r.type}:${r.key}:${r.type === "value" ? r.value : ""}`}
      render={(r) => {
        if (r.type === "head") {
          return (
            <div className="flex items-center justify-between px-1 pt-4 pb-1">
              <span className="truncate text-2xs font-semibold tracking-wide text-faint uppercase">
                {r.key}
              </span>
              {r.on > 0 ? (
                <button
                  type="button"
                  className="text-xs text-accent hover:underline"
                  onClick={() => onClear(r.key)}
                >
                  Clear
                </button>
              ) : null}
            </div>
          );
        }
        if (r.type === "more") {
          return (
            <button
              type="button"
              className="h-6 px-2 text-xs text-accent hover:underline"
              onClick={() => onMore(r.key)}
            >
              {r.open ? "Show fewer" : `Show all ${r.all.toLocaleString()}`}
            </button>
          );
        }
        return (
          <button
            type="button"
            aria-pressed={r.on}
            title={r.value}
            onClick={() => onToggle(r.key, r.value)}
            className={cn(
              "flex h-7 w-full items-center gap-2 rounded-[var(--radius-control)] px-2 text-left text-sm text-muted transition-colors hover:bg-surface-2 hover:text-fg",
              r.on && "bg-selected text-fg hover:bg-selected-2",
            )}
          >
            <span
              className={cn(
                "grid size-3.5 shrink-0 place-items-center rounded-[var(--radius-small)] border border-line-2",
                r.on && "border-accent bg-accent text-accent-fg",
              )}
            >
              {r.on ? <CheckIcon className="size-2.5" strokeWidth={3} /> : null}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {r.value.includes("/") ? shortPath(r.value) : r.value}
            </span>
            <span className="text-xs text-faint tabular-nums">{r.count.toLocaleString()}</span>
          </button>
        );
      }}
    />
  );
}

/** A thing with a picture: a character, screen, art or clip. */
function Tile({
  item,
  game,
  selected,
  rig,
  onOpen,
}: {
  item: StudyItem;
  game: string;
  selected: boolean;
  rig: ReferenceRig | null;
  onOpen: (item: StudyItem) => void;
}) {
  const project = useProjectId();
  const drag = dragOf(item, game);
  let look: ReactNode;
  if (item.picture) {
    look = <Pic path={item.picture} small alt={item.title} className="size-full object-contain" />;
  } else if (item.kind === "clip" && item.path && project) {
    look = (
      <video
        src={fileUrl(project, item.path)}
        preload="metadata"
        muted
        loop
        playsInline
        onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
        onMouseLeave={(e) => e.currentTarget.pause()}
        className="size-full object-contain"
      />
    );
  } else if (rig) {
    look = <ReferenceThumb rig={rig} />;
  } else {
    look = <Pic path={null} className="size-full" />;
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      {...(drag ? dragRef(drag, item.title) : {})}
      title={item.sub ?? item.title}
      className={cn(
        "grid w-full gap-1 rounded-[var(--radius-card)] p-1 text-left transition-colors hover:bg-surface-2",
        selected && "bg-selected hover:bg-selected-2",
      )}
    >
      <span className="relative grid aspect-square place-items-center overflow-hidden rounded-[var(--radius-control)] border border-line bg-bg-2">
        {look}
      </span>
      <span className="truncate px-0.5 text-xs text-muted">{item.title}</span>
    </button>
  );
}

/** A thing read as a line: a doc, table, timing or sound. */
function Line({
  item,
  game,
  selected,
  onOpen,
}: {
  item: StudyItem;
  game: string;
  selected: boolean;
  onOpen: (item: StudyItem) => void;
}) {
  const drag = dragOf(item, game);
  const Icon = KIND_ICON[item.kind];
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      {...(drag ? dragRef(drag, item.title) : {})}
      className={cn(
        "flex w-full items-center gap-3 border-b border-line px-2 py-2 text-left transition-colors hover:bg-surface-2",
        selected && "bg-selected hover:bg-selected-2",
      )}
    >
      <span className="grid size-7 shrink-0 place-items-center rounded-[var(--radius-control)] bg-surface-2 text-accent">
        <Icon className="size-3.5" />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="truncate text-base text-fg">{item.title}</span>
        {item.sub ? <span className="truncate text-xs text-faint">{item.sub}</span> : null}
      </span>
      {item.bytes != null ? (
        <span className="shrink-0 text-xs text-faint tabular-nums">{bytes(item.bytes)}</span>
      ) : null}
    </button>
  );
}
