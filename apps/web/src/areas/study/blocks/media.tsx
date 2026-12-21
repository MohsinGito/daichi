import { type ReactNode, useRef } from "react";
import { dragRef } from "@/data/attach";
import { useProjectId } from "@/data/project";
import type { Mark } from "@/generated/Mark";
import type { StripItem } from "@/generated/StripItem";
import { Play } from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { cn } from "@/lib/utils";
import { isClip, splitAt, useLightbox } from "../model";
import { Pic, Shot } from "../parts";
import { Empty } from "./common";

const pct = (v: number) => `${Math.min(100, Math.max(0, v))}%`;

/** One screen explained: numbered marks on the picture, and what each one is beside it. */
export function Annotated({ shot, marks }: { shot: string; marks: Mark[] }) {
  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="relative w-[250px] max-w-full shrink-0">
        <Shot
          path={shot}
          small={false}
          className="min-h-24 w-full rounded-[var(--radius-card)] border border-line-2"
        />
        {marks.map((m, i) => (
          <span
            key={`${m.x}-${m.y}-${i.toString()}`}
            className="pointer-events-none absolute grid size-[22px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-iris text-2xs font-bold text-iris-fg ring-[3px] ring-iris/35"
            style={{ left: pct(m.x), top: pct(m.y) }}
          >
            {i + 1}
          </span>
        ))}
      </div>
      {marks.length ? (
        <ol className="grid min-w-[200px] flex-1 gap-2.5">
          {marks.map((m, i) => (
            <li
              key={`${m.text}-${i.toString()}`}
              className="grid grid-cols-[22px_minmax(0,1fr)] gap-2.5 text-sm text-muted"
            >
              <span className="grid size-[22px] place-items-center rounded-full bg-surface-3 text-2xs font-bold text-fg">
                {i + 1}
              </span>
              <span>
                {m.label ? <b className="font-semibold text-fg">{m.label} · </b> : null}
                {m.text}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

const TILE = "h-[200px] w-full rounded-[var(--radius-card)] border border-line-2";

/** Pictures with captions, in rows; each opens big. */
export function Shots({ items }: { items: StripItem[] }) {
  if (items.length === 0) return <Empty />;
  return (
    <Strip items={items}>
      {(it) => <Shot path={it.file} caption={it.caption} small={false} className={TILE} />}
    </Strip>
  );
}

/** Clips in rows: hover plays one muted, a click opens it big. */
export function Clips({ items }: { items: StripItem[] }) {
  if (items.length === 0) return <Empty />;
  return (
    <Strip items={items}>
      {(it) =>
        isClip(splitAt(it.file).path) ? (
          <Clip file={it.file} caption={it.caption} />
        ) : (
          <Shot path={it.file} caption={it.caption} small={false} className={TILE} />
        )
      }
    </Strip>
  );
}

function Strip({
  items,
  children,
}: {
  items: StripItem[];
  children: (item: StripItem) => ReactNode;
}) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2.5">
      {items.map((it, i) => (
        <figure key={`${it.file}-${i.toString()}`} className="grid min-w-0 content-start gap-1.5">
          {children(it)}
          {it.caption ? (
            <figcaption className="line-clamp-2 text-xs text-faint" title={it.caption}>
              {it.caption}
            </figcaption>
          ) : null}
        </figure>
      ))}
    </div>
  );
}

function Clip({ file, caption }: { file: string; caption: string | undefined }) {
  const project = useProjectId();
  const show = useLightbox((s) => s.show);
  const video = useRef<HTMLVideoElement>(null);
  const { path, seconds } = splitAt(file);
  if (!project) return <Pic path={null} className={TILE} />;
  return (
    <button
      type="button"
      title={caption}
      onClick={() => show(file, caption)}
      onMouseEnter={() => void video.current?.play().catch(() => undefined)}
      onMouseLeave={() => video.current?.pause()}
      {...dragRef(`file:${path}`, caption)}
      className={cn("relative block cursor-zoom-in overflow-hidden bg-bg-2", TILE)}
    >
      <video
        ref={video}
        src={`${fileUrl(project, path)}#t=${seconds ?? 0.1}`}
        muted
        loop
        playsInline
        preload="metadata"
        className="size-full object-cover"
      />
      <span className="absolute bottom-1.5 left-1.5 grid size-5 place-items-center rounded-full bg-scrim text-fg">
        <Play className="size-3" />
      </span>
    </button>
  );
}
