import { useState } from "react";
import { toast } from "sonner";
import { routeForRef } from "@/app/navigation";
import { dragRef, spotRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import { runJob } from "@/dock/ask";
import type { JourneyPicture } from "@/generated/JourneyPicture";
import type { LookMark } from "@/generated/LookMark";
import type { PlayRef } from "@/generated/PlayRef";
import { Button, Illustration, Input } from "@/kit";
import { Check, Play } from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { offJob, type Placed, pageFile } from "./model";

/** A picture's address; a Scenario's picture carries when it was taken, so a new one shows. */
function pictureUrl(project: string, picture: JourneyPicture): string {
  const url = fileUrl(project, picture.path);
  return picture.at ? `${url}${url.includes("?") ? "&" : "?"}t=${picture.at}` : url;
}

/** A picture of the page, or a quiet stand-in while the game has none for it. */
export function Art({
  picture,
  className,
}: {
  picture: JourneyPicture | undefined;
  className?: string;
}) {
  const project = useProjectId();
  const [failed, setFailed] = useState<string | null>(null);
  if (!picture || !project || failed === picture.path) {
    return (
      <span className={cn("grid place-items-center overflow-hidden bg-bg-2", className)}>
        <Illustration name="compass" className="size-1/2 opacity-40" />
      </span>
    );
  }
  return (
    <img
      src={pictureUrl(project, picture)}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(picture.path)}
      className={cn("bg-bg-2 object-cover", className)}
    />
  );
}

/** Opens a Scenario in Scene view. */
export function playScenario(play: PlayRef) {
  const to = routeForRef(`scenario:${play.id}`);
  if (to) useApp.getState().navigate(to.area, to.path, to.params);
}

/**
 * One thing to play and judge: its picture, the question, what to look for, then Play it, Looks
 * right and Something's off (the user's words go to an agent with the check and its links).
 */
export function CheckCard({ placed, named }: { placed: Placed; named?: boolean }) {
  const project = useProjectId();
  const { check, stop } = placed;
  const [words, setWords] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mark = check.mark?.mark;

  const look = async (next: LookMark | null, said?: string) => {
    if (!project) return false;
    setBusy(true);
    try {
      await rpc("design.look", {
        project,
        check: check.key,
        ...(next ? { mark: next } : {}),
        ...(said ? { words: said } : {}),
      });
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const sendOff = async () => {
    const said = words?.trim();
    if (!said || !(await look("off", said))) return;
    setWords(null);
    await runJob(offJob(placed, said));
  };

  return (
    <article
      // Not while they type what's off: the field's text stays selectable.
      {...(words === null
        ? dragRef(
            spotRef(pageFile(stop.id), `/checks/${stop.checks.indexOf(check)}`),
            check.ask.length > 48 ? `${check.ask.slice(0, 47)}…` : check.ask,
          )
        : {})}
      className={cn(
        "grid grid-cols-[74px_minmax(0,1fr)] gap-3 rounded-[var(--radius-sheet)] border bg-surface p-3 transition-colors duration-[var(--dur-fast)] @max-[560px]:grid-cols-[58px_minmax(0,1fr)]",
        mark === "ok"
          ? "border-accent/40 bg-selected"
          : mark === "off"
            ? "border-warn/45"
            : "border-line-2 hover:border-faint",
      )}
    >
      <Art
        picture={check.picture}
        className={cn(
          "h-[118px] w-[74px] rounded-[var(--radius-card)] border border-line-2 object-top @max-[560px]:h-24 @max-[560px]:w-[58px]",
          mark && "opacity-60 saturate-50",
        )}
      />
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-faint">
          {named ? <span>{stop.title}</span> : null}
          {named && check.minutes ? <span aria-hidden>·</span> : null}
          {check.minutes ? <span>{check.minutes} min</span> : null}
        </span>
        <b className="text-md leading-snug font-semibold text-fg">{check.ask}</b>
        {check.look ? (
          <p className="text-sm leading-relaxed text-muted">
            <em className="mr-1 text-2xs font-bold tracking-widest text-accent-2 uppercase not-italic">
              Look for
            </em>
            {check.look}
          </p>
        ) : null}
        {mark === "ok" ? (
          <span className="mt-auto flex items-center gap-1.5 pt-1 text-sm font-semibold text-accent-2">
            <Check aria-hidden className="size-3.5" />
            Looks right
            <Undo onClick={() => void look(null)} />
          </span>
        ) : mark === "off" ? (
          <span className="mt-auto grid gap-0.5 pt-1 text-sm">
            <span className="flex items-center gap-1.5 font-semibold text-warn">
              Sent to the agent as a fix
              <Undo onClick={() => void look(null)} />
            </span>
            {check.mark?.words ? (
              <span className="line-clamp-2 text-xs text-muted">“{check.mark.words}”</span>
            ) : null}
          </span>
        ) : (
          <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
            {check.play?.found ? (
              <Button
                size="sm"
                variant="outline"
                icon={Play}
                onClick={() => check.play && playScenario(check.play)}
              >
                Play it
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="primary"
              icon={Check}
              disabled={busy}
              onClick={() => void look("ok")}
            >
              Looks right
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setWords((w) => (w === null ? "" : null))}
            >
              Something's off
            </Button>
          </div>
        )}
      </div>
      {words !== null && !mark ? (
        <div className="col-span-2 flex gap-1.5">
          <Input
            autoFocus
            aria-label="What's off"
            value={words}
            onChange={(e) => setWords(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void sendOff();
              if (e.key === "Escape") setWords(null);
            }}
            placeholder="What's off? Say it in your own words…"
            className="min-w-0 flex-1"
          />
          <Button
            variant="iris"
            loading={busy}
            disabled={!words.trim()}
            onClick={() => void sendOff()}
          >
            Send
          </Button>
        </div>
      ) : null}
    </article>
  );
}

function Undo({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="font-medium text-faint underline hover:text-fg"
    >
      undo
    </button>
  );
}
