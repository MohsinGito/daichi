import type { ReactNode } from "react";
import { dragRef } from "@/data/attach";
import { useProjectId } from "@/data/project";
import { Dialog, Illustration, Tooltip } from "@/kit";
import { fileUrl, previewUrl } from "@/lib/core";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { allPath, hasPreview, isClip, isPicture, splitAt, useLightbox } from "./model";

/**
 * A picture from a studied game, or a quiet stand-in. `small`: shown small (a tile, a card), so
 * the core's small preview is enough when it makes one.
 */
export function Pic({
  path,
  small,
  className,
  alt,
}: {
  path: string | undefined | null;
  small?: boolean | undefined;
  className?: string | undefined;
  alt?: string | undefined;
}) {
  const project = useProjectId();
  if (!path || !project) {
    return (
      <span className={cn("grid place-items-center overflow-hidden bg-bg-2", className)}>
        <Illustration name="compass" className="size-1/2 opacity-50" />
      </span>
    );
  }
  const url = small && hasPreview(path) ? previewUrl(project, path) : fileUrl(project, path);
  return (
    <img
      src={url}
      alt={alt ?? ""}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn("bg-bg-2 object-cover", className)}
    />
  );
}

/** A picture that opens big, and drags into the chat as its file. */
export function Shot({
  path,
  caption,
  className,
  small = true,
}: {
  path: string | undefined | null;
  caption?: string | undefined;
  className?: string;
  small?: boolean;
}) {
  const show = useLightbox((s) => s.show);
  if (!path) return <Pic path={null} className={className} />;
  return (
    <button
      type="button"
      title={caption}
      onClick={() => show(path, caption)}
      {...dragRef(`file:${splitAt(path).path}`, caption)}
      className={cn("block cursor-zoom-in overflow-hidden", className)}
    >
      <Pic path={splitAt(path).path} small={small} alt={caption} className="size-full" />
    </button>
  );
}

/**
 * Where a fact came from, as a small tag: a picture shows on hover and opens big, a clip plays at
 * its second, a doc opens in See all, a link opens in the browser.
 */
export function Cite({
  cite,
  at,
  className,
}: {
  cite: string;
  at?: string | undefined;
  className?: string | undefined;
}) {
  const show = useLightbox((s) => s.show);
  const navigate = useApp((s) => s.navigate);
  const game = useApp((s) => (s.route.path[0] === "game" ? s.route.path[1] : undefined));
  if (!cite) return null;
  const label =
    cite
      .split("/")
      .pop()
      ?.replace(/^https?:\/\/(www\.)?/, "") ?? cite;
  const tag = cn(
    "ml-1.5 inline-flex h-[18px] max-w-[220px] items-center truncate rounded-[var(--radius-small)] bg-surface-3 px-1.5 align-[1px] text-2xs font-medium text-muted",
    className,
  );
  if (/^https?:\/\//.test(cite)) {
    return (
      <a href={cite} target="_blank" rel="noreferrer" className={cn(tag, "hover:text-fg")}>
        {label}
      </a>
    );
  }
  if (!at) return <span className={tag}>{label}</span>;
  const { path } = splitAt(at);
  if (isPicture(path) || isClip(path)) {
    const button = (
      <button
        type="button"
        onClick={() => show(at)}
        {...dragRef(`file:${path}`)}
        className={cn(tag, "cursor-zoom-in hover:text-fg")}
      >
        {label}
      </button>
    );
    if (!isPicture(path)) return button;
    return (
      <Tooltip
        content={<Pic path={path} small className="h-28 w-48 rounded-[var(--radius-small)]" />}
      >
        {button}
      </Tooltip>
    );
  }
  return (
    <button
      type="button"
      onClick={() => game && navigate("study", allPath(game, "doc", path))}
      {...dragRef(`file:${path}`)}
      className={cn(tag, "hover:text-fg")}
    >
      {label}
    </button>
  );
}

/** A section's title, with a quiet note and actions beside it; `drag`: the section's ref. */
export function SectionTitle({
  title,
  note,
  drag,
  children,
}: {
  title: ReactNode;
  note?: ReactNode;
  drag?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
      {...(drag ? dragRef(drag, typeof title === "string" ? title : undefined) : {})}
    >
      <h2 className="text-lg font-semibold text-fg">{title}</h2>
      {note ? <span className="text-xs text-faint">{note}</span> : null}
      {children ? <span className="ml-auto flex items-center gap-2">{children}</span> : null}
    </div>
  );
}

/** What was looked for and not found. */
export function NotFound({ children }: { children?: ReactNode }) {
  return <span className="text-faint italic">{children ?? "not found yet"}</span>;
}

/** The picture or clip opened big (one for the whole area). */
export function Lightbox() {
  const project = useProjectId();
  const open = useLightbox((s) => s.open);
  const close = useLightbox((s) => s.close);
  if (!open || !project) return null;
  const url = fileUrl(project, open.path);
  return (
    <Dialog
      open
      onOpenChange={(o) => (o ? null : close())}
      title={open.caption ?? open.path.split("/").pop()}
      className="top-[6vh] max-h-[88vh] w-[min(1100px,94vw)]"
    >
      <div className="grid min-h-0 place-items-center bg-bg-2 p-3">
        {isClip(open.path) ? (
          // biome-ignore lint/a11y/useMediaCaption: game footage has no captions
          <video
            src={open.seconds ? `${url}#t=${open.seconds}` : url}
            controls
            autoPlay
            className="max-h-[74vh] max-w-full rounded-[var(--radius-small)]"
          />
        ) : (
          <img
            src={url}
            alt=""
            className="max-h-[74vh] max-w-full rounded-[var(--radius-small)] object-contain"
          />
        )}
      </div>
    </Dialog>
  );
}
