import { type CSSProperties, type ReactNode, useMemo } from "react";
import { dragRef } from "@/data/attach";
import { useContent } from "@/data/project";
import { TileZoom, TreeRow } from "@/kit";
import {
  Box,
  Clapperboard,
  Folder,
  FolderOpen,
  type IconType,
  LayoutTemplate,
  Puzzle,
} from "@/kit/icons";
import { usePlay } from "@/stores/play";
import { commonParts, dirParts, openFolder, relativeDirs } from "../shared/folders";
import { useKitSlices } from "../ui/KitView";
import { type ContentTab, inPlay, KINDS, useContentTabs } from "./Bottom";

/** A Content section: a kind of game content. Pictures and sounds live in Assets. */
export type Section = ContentTab;

const ICONS: Record<Section, IconType> = {
  scenes: Clapperboard,
  actors: Box,
  screens: LayoutTemplate,
  kits: Puzzle,
};

const LABELS: Record<Section, string> = {
  scenes: "Scenes",
  actors: "Actors",
  screens: "Screens",
  kits: "Kits",
};

export function sectionLabel(s: Section): string {
  return LABELS[s];
}

/** How many items each section has, and the folders of the open one's items. */
function useLibrary(section: Section) {
  const tabs = useContentTabs();
  const items = useContent();
  const slices = useKitSlices();
  const counts = Object.fromEntries(tabs.map((t) => [t.value, t.count])) as Record<Section, number>;
  const dirs = useMemo((): string[][] => {
    const all = (items ?? []).filter((i) => KINDS[section].includes(i.kind) && inPlay(i));
    const files = [...relativeDirs(all, (i) => i.path).values()];
    // Kits › Slices and the folders the slices are arranged in.
    if (section === "kits")
      return [...files, ...slices.map((s) => ["Slices", ...(s.folder ? s.folder.split("/") : [])])];
    return files;
  }, [section, items, slices]);
  return { counts, dirs };
}

/**
 * The Content tab: the library on the left — game content (Scenes, Actors, Screens, Kits), each with a count, the open section showing its folders down
 * to the one open — and the shelf (`children`) on the right, with a count and a tile size slider.
 */
export function ContentDrawer({
  section,
  onSection,
  children,
}: {
  section: Section;
  onSection: (s: Section) => void;
  children: ReactNode;
}) {
  const { counts, dirs } = useLibrary(section);
  const items = useContent();
  // The folder each section's files share: rows drag as real folders (Kits' are the kit's own).
  const tops = useMemo(
    () =>
      Object.fromEntries(
        (["scenes", "actors", "screens"] as const).map((s) => [
          s,
          commonParts(
            (items ?? [])
              .filter((i) => KINDS[s].includes(i.kind) && inPlay(i))
              .map((i) => dirParts(i.path)),
          ),
        ]),
      ) as Partial<Record<Section, string[]>>,
    [items],
  );
  const tile = usePlay((s) => s.tile);
  const setTile = usePlay((s) => s.setTile);
  const at = usePlay((s) => s.folders[section]) ?? [];
  const setFolder = usePlay((s) => s.setFolder);
  // The folders inside each folder on the open path: the tree, opened down to `at`.
  const levels = useMemo(() => {
    const out: { path: string[]; name: string; count: number; depth: number }[] = [];
    const walk = (prefix: string[], depth: number) => {
      for (const f of openFolder(dirs, (d) => d, prefix).folders) {
        const path = [...prefix, f.name];
        out.push({ path, name: f.name, count: f.count, depth });
        if (at[prefix.length] === f.name) walk(path, depth + 1);
      }
    };
    walk([], 1);
    return out;
  }, [dirs, at]);

  const row = (s: Section) => {
    const open = s === section;
    const top = tops[s] ?? [];
    const folder = (path: string[], name: string) =>
      top.length + path.length > 0 ? dragRef(`file:${[...top, ...path].join("/")}`, name) : {};
    return (
      <div key={s}>
        <TreeRow
          {...folder([], LABELS[s])}
          icon={ICONS[s]}
          name={LABELS[s]}
          open={open && levels.length > 0 ? true : undefined}
          selected={open && at.length === 0}
          onClick={() => {
            if (open) setFolder(s, []);
            else onSection(s);
          }}
          badge={<span className="ml-auto text-2xs text-faint tabular-nums">{counts[s]}</span>}
        />
        {open
          ? levels.map((l) => {
              const here = l.path.join("/") === at.join("/");
              return (
                <TreeRow
                  key={l.path.join("/")}
                  {...(s === "kits" ? {} : folder(l.path, l.name))}
                  depth={l.depth}
                  icon={here ? FolderOpen : Folder}
                  name={l.name}
                  selected={here}
                  onClick={() => setFolder(s, l.path)}
                  badge={
                    <span className="ml-auto text-2xs text-faint tabular-nums">{l.count}</span>
                  }
                />
              );
            })
          : null}
      </div>
    );
  };

  return (
    <div className="flex min-h-0 flex-1">
      <nav
        aria-label="Content library"
        className="w-44 shrink-0 overflow-auto border-r border-line px-1 py-1.5"
      >
        {(["scenes", "actors", "screens", "kits"] as const).map(row)}
      </nav>
      <div
        className="flex min-w-0 flex-1 flex-col"
        style={{ "--tile": `${tile}px` } as CSSProperties}
      >
        {children}
        <div className="flex h-7 shrink-0 items-center gap-3 border-t border-line px-3 text-2xs text-faint">
          <span className="tabular-nums">
            {counts[section]}{" "}
            {LABELS[section].toLowerCase().slice(0, counts[section] === 1 ? -1 : undefined)}
          </span>
          <span className="ml-auto">
            <TileZoom value={tile} onChange={setTile} min={96} max={240} />
          </span>
        </div>
      </div>
    </div>
  );
}
