import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";
import { type P, wire } from "./layout";

/** Chart series colour `i` (tokens `--chart-1…6`, then around again). */
export const series = (i: number) => `var(--chart-${(i % 6) + 1})`;

/** A block with nothing in it yet. */
export function Empty({ children = "Nothing here yet" }: { children?: string }) {
  return <p className="text-xs text-faint italic">{children}</p>;
}

/** An element's width in pixels, kept up to date (0 until measured): put `ref` on the element. */
export function useWidth<T extends HTMLElement>() {
  const [width, setWidth] = useState(0);
  const ref = useCallback((el: T | null) => {
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Arrows between points, drawn in pixels over a `width` × `height` box, with their labels. */
export function Wires({
  width,
  height,
  wires,
  color = "var(--accent)",
}: {
  width: number;
  height: number;
  wires: { a: P; b: P; bend?: number; label?: string | undefined }[];
  color?: string;
}) {
  const drawn = wires.map((w) => ({ ...wire(w.a, w.b, w.bend ?? 0), label: w.label }));
  return (
    <>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="pointer-events-none absolute inset-0"
        aria-hidden
      >
        {drawn.map((w) => (
          <g key={w.path}>
            <path d={w.path} fill="none" stroke={color} strokeWidth={1.75} strokeOpacity={0.7} />
            <path d={w.head} fill={color} />
          </g>
        ))}
      </svg>
      {drawn.map((w) =>
        w.label ? (
          <span
            key={`${w.path}-label`}
            title={w.label}
            className={cn(
              "absolute max-w-[120px] -translate-x-1/2 -translate-y-1/2 truncate rounded-[var(--radius-small)]",
              "bg-surface px-1 text-2xs text-muted",
            )}
            style={{ left: w.mid.x, top: w.mid.y }}
          >
            {w.label}
          </span>
        ) : null,
      )}
    </>
  );
}
