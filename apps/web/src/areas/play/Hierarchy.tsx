import type { TreeNode } from "@daichi/kit/messages";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { dragRef } from "@/data/attach";
import { EmptyState, TreeRow, VirtualList } from "@/kit";
import {
  Box,
  Circle,
  Code2,
  EyeOff,
  FileText,
  type IconType,
  ImageIcon as Image,
  Layers,
  LayoutTemplate,
} from "@/kit/icons";
import { cn } from "@/lib/utils";
import { usePlay } from "@/stores/play";
import { lineBeside, placeOf } from "./inspector/site";
import { refOfNode } from "./refs";

/** A node's icon by what it is: an actor, a picture, text, a screen, a group. */
function iconOf(n: TreeNode): IconType {
  const t = n.type.toLowerCase();
  if (/actor/.test(t)) return Box;
  if (/image|sprite|slice|tile/.test(t)) return Image;
  if (/text|label|bitmap/.test(t)) return FileText;
  if (/layout|ui|screen|panel|stack/.test(t)) return LayoutTemplate;
  if (/container|group|scene|layer/.test(t)) return Layers;
  return "code" in n.source && !placeOf(n) ? Code2 : Circle;
}

interface Line {
  node: TreeNode;
  depth: number;
  hasKids: boolean;
  dim: boolean;
}

/** A row of the list: a node, or the "From code" heading. */
type Item = Line | "code";

/**
 * The visible rows: top-level nodes, and the children of `expanded` ones only. A scene can hold
 * thousands of nodes, so nothing opens until asked.
 */
function flatten(
  nodes: TreeNode[],
  expanded: Set<string>,
  shows: (n: TreeNode) => boolean,
  dim: (n: TreeNode) => boolean,
): Line[] {
  const ids = new Set(nodes.map((n) => n.id));
  const kids = new Map<string | undefined, TreeNode[]>();
  for (const n of nodes) {
    if (!shows(n)) continue;
    const parent = n.parent && ids.has(n.parent) ? n.parent : undefined;
    const list = kids.get(parent);
    if (list) list.push(n);
    else kids.set(parent, [n]);
  }
  const out: Line[] = [];
  const walk = (parent: string | undefined, depth: number) => {
    for (const n of kids.get(parent) ?? []) {
      const has = (kids.get(n.id)?.length ?? 0) > 0;
      out.push({ node: n, depth, hasKids: has, dim: dim(n) });
      if (has && expanded.has(n.id)) walk(n.id, depth + 1);
    }
  };
  walk(undefined, 0);
  return out;
}

/** What a click or key adds to the selection: one row, toggle one, or a range. */
interface Mods {
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
}

/**
 * The node tree a running game reports. Nodes made by code have the line that made them behind their
 * name (doc 25). Beside nodes from content files they are a separate dimmed group; an engine whose own
 * files say what is where has one list, with what code made dimmed in it.
 *
 * Selection works like Unity's Hierarchy: click selects one row, ⌘/Ctrl-click toggles a row,
 * Shift-click selects the range from the last clicked row, a click on empty space clears.
 * ↑/↓ move (Shift extends), ← collapses or goes to the parent, → expands or goes to the first
 * child, ⌘A selects every shown row. Alt-click an arrow to open or close everything under it.
 * The last row picked is the active one: the Inspector and the canvas follow it.
 */
export function Hierarchy({
  tree,
  selected,
  selection,
  onSelect,
  onOpen,
  onDropActor,
  empty,
}: {
  tree: TreeNode[];
  /** What it says with nothing to list. */
  empty: string;
  /** The active row. */
  selected: string | null;
  /** Every selected row, the active one included. */
  selection: readonly string[];
  onSelect: (active: string | null, all: string[]) => void;
  /** Double-click: open an actor instance or a layout in Scene view. */
  onOpen?: (node: TreeNode) => void;
  onDropActor?: (actor: string) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  // Selecting a node (on the canvas too) opens the nodes above it, once.
  useEffect(() => {
    if (!selected) return;
    const parents = new Map(tree.map((n) => [n.id, n.parent]));
    const up: string[] = [];
    for (let p = parents.get(selected); p && !up.includes(p); p = parents.get(p)) up.push(p);
    if (up.length === 0) return;
    setExpanded((e) => (up.every((id) => e.has(id)) ? e : new Set([...e, ...up])));
  }, [selected, tree]);
  const items = useMemo((): Item[] => {
    // One tree in the engine's own files: what code added stands where it is in it.
    if (tree.some(placeOf))
      return flatten(
        tree,
        expanded,
        () => true,
        (n) => "code" in n.source && !placeOf(n),
      );
    const isFile = (n: TreeNode) => "file" in n.source;
    const files = flatten(tree, expanded, isFile, () => false);
    const both = files.length > 0;
    const code = flatten(
      tree,
      expanded,
      (n) => !isFile(n),
      () => both,
    );
    return [...files, ...(both && code.length > 0 ? ["code" as const] : []), ...code];
  }, [tree, expanded]);
  const lines = useMemo(() => items.filter((i): i is Line => i !== "code"), [items]);
  const codeCount = useMemo(() => tree.filter((n) => !("file" in n.source)).length, [tree]);
  const order = useMemo(() => lines.map((l) => l.node.id), [lines]);
  const byId = useMemo(() => new Map(lines.map((l) => [l.node.id, l])), [lines]);
  // The selected row stays in view, however it was picked (a click deeper on the canvas too).
  useEffect(() => {
    if (selected) setScrollTo(items.findIndex((i) => i !== "code" && i.node.id === selected));
  }, [selected, items]);
  const parentOf = useMemo(() => new Map(tree.map((n) => [n.id, n.parent])), [tree]);
  const anchor = useRef<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [scrollTo, setScrollTo] = useState<number>();
  const picked = useMemo(() => new Set(selection), [selection]);
  const dragging = usePlay((s) => s.dragging);
  const toggle = (id: string, deep = false) =>
    setExpanded((c) => {
      const n = new Set(c);
      const open = !n.has(id);
      const ids = [id];
      // Alt: everything under it too.
      if (deep)
        for (let i = 0; i < ids.length; i++)
          for (const k of tree) if (k.parent === ids[i]) ids.push(k.id);
      for (const x of ids) {
        if (open) n.add(x);
        else n.delete(x);
      }
      return n;
    });

  const choose = (id: string, e: Mods) => {
    const at = anchor.current ? order.indexOf(anchor.current) : -1;
    if (e.shiftKey && at >= 0) {
      const to = order.indexOf(id);
      const range = order.slice(Math.min(at, to), Math.max(at, to) + 1);
      const keep = e.metaKey || e.ctrlKey ? selection.filter((x) => !range.includes(x)) : [];
      onSelect(id, [...keep, ...range]);
      return;
    }
    anchor.current = id;
    if (e.metaKey || e.ctrlKey) {
      if (picked.has(id)) {
        const rest = selection.filter((x) => x !== id);
        onSelect(rest.at(-1) ?? null, rest);
      } else onSelect(id, [...selection, id]);
      return;
    }
    onSelect(id, [id]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (order.length === 0) return;
    const mod = e.metaKey || e.ctrlKey;
    const at = selected ? order.indexOf(selected) : -1;
    const go = (i: number) => {
      const id = order[Math.max(0, Math.min(order.length - 1, i))];
      if (!id) return;
      if (e.shiftKey && !anchor.current) anchor.current = selected ?? id;
      choose(id, { shiftKey: e.shiftKey, metaKey: false, ctrlKey: false });
      setScrollTo(order.indexOf(id));
    };
    const line = selected ? byId.get(selected) : undefined;
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at < 0 ? order.length - 1 : at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(order.length - 1);
    else if (e.key === "ArrowRight" && line) {
      if (line.hasKids && !expanded.has(line.node.id)) toggle(line.node.id, e.altKey);
      else if (line.hasKids) go(at + 1);
    } else if (e.key === "ArrowLeft" && line) {
      const up = parentOf.get(line.node.id);
      if (line.hasKids && expanded.has(line.node.id)) toggle(line.node.id, e.altKey);
      else if (up && byId.has(up)) go(order.indexOf(up));
    } else if (mod && e.key.toLowerCase() === "a") {
      onSelect(selected ?? order[0] ?? null, [...order]);
    } else return;
    e.preventDefault();
    e.stopPropagation();
    wrap.current?.focus({ preventScroll: true });
  };

  if (tree.length === 0) {
    return (
      <EmptyState compact title="Nothing to list yet">
        {empty}
      </EmptyState>
    );
  }
  const line = (l: Line) => (
    <TreeRow
      icon={iconOf(l.node)}
      name={
        <>
          {l.node.name}
          {l.node.parent?.startsWith("site:") ? null : (
            <span className="pl-2 font-mono text-2xs text-faint">{lineBeside(l.node)}</span>
          )}
        </>
      }
      depth={l.depth}
      open={l.hasKids ? expanded.has(l.node.id) : undefined}
      onToggle={() => toggle(l.node.id)}
      selected={picked.has(l.node.id)}
      muted={l.dim || !l.node.visible}
      onClick={(e) => {
        e.stopPropagation();
        if (e.altKey && l.hasKids) {
          toggle(l.node.id, true);
          return;
        }
        choose(l.node.id, e);
      }}
      onDoubleClick={() => onOpen?.(l.node)}
      {...dragRef(refOfNode(l.node.source), l.node.name)}
      title={"code" in l.node.source ? l.node.source.code : l.node.source.pointer}
      actions={
        <>
          {!l.node.visible ? <EyeOff className="size-3" /> : null}
          <span className="font-mono text-2xs">{l.node.type}</span>
        </>
      }
    />
  );
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a drop zone for actors dragged from the content browser
    <div
      className={cn(
        "flex h-full min-h-0 flex-col",
        dragging && "outline-1 outline-dashed outline-accent",
      )}
      onDragOver={(e) => {
        if (dragging) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        const actor = e.dataTransfer.getData("application/x-daichi-actor") || dragging;
        if (actor) onDropActor?.(actor);
      }}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the rows are buttons; this adds tree keys and click-on-empty to clear */}
      <div
        ref={wrap}
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col outline-none"
        onKeyDown={onKeyDown}
        onClick={() => {
          anchor.current = null;
          onSelect(null, []);
        }}
      >
        <VirtualList
          items={items}
          rowHeight={24}
          scrollTo={scrollTo}
          getKey={(item) => (item === "code" ? "code" : item.node.id)}
          render={(item) =>
            item === "code" ? (
              <p className="flex h-6 items-center gap-1.5 px-2 text-sm text-faint">
                <span className="w-3" />
                <Code2 className="size-3.5" /> Made by code · {codeCount}
              </p>
            ) : (
              line(item)
            )
          }
        />
      </div>
    </div>
  );
}
