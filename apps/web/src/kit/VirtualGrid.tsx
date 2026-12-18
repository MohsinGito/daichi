import { defaultRangeExtractor, type Range, useVirtualizer } from "@tanstack/react-virtual";
import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";

/** A row of a grid: a group's header, a row of tiles (items `from` to `to`, not included), or
 * one item across the whole width. */
export type GridRow =
  | { type: "head"; item: number }
  | { type: "tiles"; from: number; to: number }
  | { type: "wide"; item: number };

/**
 * Lays `items` in rows of `cols`: a header row each time `group` changes from the item before, and
 * `wide` items on a row of their own.
 */
export function gridRows<T>(
  items: readonly T[],
  cols: number,
  group?: (item: T) => string,
  wide?: (item: T) => boolean,
): GridRow[] {
  const rows: GridRow[] = [];
  let tiles: { type: "tiles"; from: number; to: number } | null = null;
  let last: string | undefined;
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as T;
    if (group) {
      const g = group(item);
      if (i === 0 || g !== last) {
        rows.push({ type: "head", item: i });
        tiles = null;
      }
      last = g;
    }
    if (wide?.(item)) {
      rows.push({ type: "wide", item: i });
      tiles = null;
    } else if (tiles && tiles.to - tiles.from < cols) {
      tiles.to = i + 1;
    } else {
      tiles = { type: "tiles", from: i, to: i + 1 };
      rows.push(tiles);
    }
  }
  return rows;
}

/**
 * A virtualized grid of tiles in its own scroll box: as many columns of at least `tile` px as fit,
 * stretched to fill the row. Rows are measured once drawn, so tiles may be any height. Items
 * arrive sorted by `group`; a header starts each group and sticks to the top while it scrolls.
 * Pass `group`, `wide` and `header` as stable functions (module level or memoized).
 */
export function VirtualGrid<T>({
  items,
  getKey,
  render,
  tile,
  tileHeight = (w) => w,
  gap = 10,
  group,
  header,
  wide,
  onEnd,
  className,
  overscan = 4,
}: {
  items: readonly T[];
  getKey: (item: T) => string;
  render: (item: T) => ReactNode;
  /** A tile's least width (px). */
  tile: number;
  /** A row of tiles' height for a column width, until it is measured (default: square). */
  tileHeight?: (width: number) => number;
  /** Space between tiles and under each row of tiles (px). */
  gap?: number;
  /** What group an item is in; a header row starts each run of one group. */
  group?: (item: T) => string;
  /** A group's header, from its first item (default: the group). Give it a background: it
   * sticks over the tiles. */
  header?: (first: T) => ReactNode;
  /** Items that take a whole row (list rows among tiles). */
  wide?: (item: T) => boolean;
  /** Scrolled near the end (load the next page). Called again on each scroll there. */
  onEnd?: () => void;
  /** On the scroll box (padding goes here). */
  className?: string;
  overscan?: number;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const observer = new ResizeObserver(([e]) => setWidth(e?.contentRect.width ?? 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const cols = Math.max(1, Math.floor((width + gap) / (tile + gap)));
  const column = width > 0 ? (width - gap * (cols - 1)) / cols : tile;
  const rows = useMemo(() => gridRows(items, cols, group, wide), [items, cols, group, wide]);
  const heads = useMemo(() => rows.flatMap((r, i) => (r.type === "head" ? [i] : [])), [rows]);
  const sticky = useRef(-1);
  const virtualizer = useVirtualizer({
    count: width > 0 ? rows.length : 0,
    getScrollElement: () => parent.current,
    estimateSize: (i) => {
      const row = rows[i];
      if (row?.type === "head") return 36;
      if (row?.type === "wide") return 44;
      return tileHeight(column) + gap;
    },
    overscan,
    getItemKey: (i) => {
      const row = rows[i];
      const first = row ? items[row.type === "tiles" ? row.from : row.item] : undefined;
      // Columns in the key: a new column count starts fresh measurements.
      return first === undefined ? i : `${row?.type}:${cols}:${getKey(first)}`;
    },
    // The header of the group at the top stays drawn, to stick.
    rangeExtractor: useCallback(
      (range: Range) => {
        sticky.current = heads.findLast((h) => h <= range.startIndex) ?? -1;
        const shown = defaultRangeExtractor(range);
        return sticky.current >= 0 && !shown.includes(sticky.current)
          ? [sticky.current, ...shown]
          : shown;
      },
      [heads],
    ),
  });
  const virtual = virtualizer.getVirtualItems();
  const last = virtual[virtual.length - 1]?.index ?? -1;
  useEffect(() => {
    if (onEnd && last >= 0 && last >= rows.length - 1 - overscan) onEnd();
  }, [onEnd, last, rows.length, overscan]);

  return (
    <div ref={parent} className={cn("min-h-0 flex-1 overflow-auto", className)}>
      <div ref={inner} style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
        {virtual.map((v) => {
          const row = rows[v.index];
          if (!row) return null;
          const first = items[row.type === "tiles" ? row.from : row.item];
          if (first === undefined) return null;
          return (
            <div
              key={v.key}
              data-index={v.index}
              ref={virtualizer.measureElement}
              style={
                v.index === sticky.current
                  ? { position: "sticky", top: 0, zIndex: 1 }
                  : {
                      position: "absolute",
                      top: 0,
                      left: 0,
                      right: 0,
                      transform: `translateY(${v.start}px)`,
                    }
              }
            >
              {row.type === "head" ? (
                header ? (
                  header(first)
                ) : (
                  group?.(first)
                )
              ) : row.type === "wide" ? (
                render(first)
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    gap,
                    paddingBottom: gap,
                  }}
                >
                  {items.slice(row.from, row.to).map((item) => (
                    <Fragment key={getKey(item)}>{render(item)}</Fragment>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
