import { type ReactNode, useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { rpc } from "@/data/core";
import { useProcs, useProject, useProjectId } from "@/data/project";
import { useDock } from "@/dock/store";
import type { ProcInfo } from "@/generated/ProcInfo";
import { Button, Spinner } from "@/kit";
import { CircleAlert, ExternalLink, Play, RotateCw, ScrollText } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { type GameSession, useGame } from "@/stores/game";
import { usePlay } from "@/stores/play";
import { useDevProc } from "./DevServer";
import { sendLink, useDevUrl, useSession } from "./link";

/*
 * Where a run stands, step by step, so the user always sees what is happening (doc 28): the
 * game's server starting (with its own output), the page loading, the game joining Daichi, and
 * running. The server starts on its own when a game opens; the Game view waits for Play.
 */

export type RunPhase =
  /** No run command, or nothing asked for yet. */
  | "idle"
  /** The game's server is starting (Daichi launched it, its port doesn't answer yet). */
  | "server"
  /** The server answers and the page is loading. */
  | "loading"
  /** The game has joined Daichi. */
  | "running"
  /** The page has loaded and nothing in it joined: the game plays, and Daichi can't see into it. */
  | "alone"
  /** The server exited or failed to start. */
  | "failed"
  /** Daichi's server is off and nothing is starting it (stopped by hand, or not started yet
   * while something Daichi didn't start holds the port). */
  | "off";

/** The same in a few words, where there is only room for those. */
export const RUN_SAYS: Partial<Record<RunPhase, string>> = {
  server: "Starting the game's server…",
  loading: "Loading…",
  failed: "The game's server stopped",
  off: "The game's server is off",
};

export interface RunState {
  phase: RunPhase;
  proc: ProcInfo | undefined;
}

/** A start Daichi asked for and the core hasn't reported yet (so "off" doesn't flash meanwhile). */
const useStarting = create<{ starting: boolean; set: (starting: boolean) => void }>()((set) => ({
  starting: false,
  set: (starting) => set({ starting }),
}));

/** The frames whose page has loaded, by link session. */
const usePages = create<{ loaded: Record<string, boolean> }>()(() => ({ loaded: {} }));

function setLoaded(name: string, is: boolean): void {
  usePages.setState((s) => ({ loaded: { ...s.loaded, [name]: is } }));
}

/**
 * What the frame of a game's page calls once the page has loaded. The link is the first thing in
 * the page, so a game that hasn't joined by then has none. Another address, or a page that went
 * away, starts over.
 */
export function usePageLoad(name: string, address: string): () => void {
  const connected = useSession(name)?.connected ?? false;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another address is another page
  useEffect(() => {
    if (!connected) setLoaded(name, false);
  }, [name, address, connected]);
  return useCallback(() => setLoaded(name, true), [name]);
}

/**
 * The phase of the run in link session `name`: the server's state first, then the page's. `asked`
 * is whether this view wants the game loaded (Play pressed, or the Scene view showing).
 */
export function useRunState(name: string, asked: boolean): RunState {
  const session = useSession(name);
  const loaded = usePages((s) => s.loaded[name]);
  const proc = useDevProc();
  const devUrl = useDevUrl();
  // Only a server Daichi started counts: a copy started elsewhere has no link back to Daichi.
  // Without a known process (a URL-only run command) the server counts as up.
  const mine = proc?.status === "running";
  const up = proc ? mine && proc.portOpen : !!devUrl;
  const failed = !!proc && !mine && (proc.status === "failed" || proc.status === "exited");
  const starting = useStarting((s) => s.starting);
  const off = !!proc && !mine && proc.status === "stopped" && !starting;
  const phase: RunPhase =
    !devUrl || !asked
      ? "idle"
      : session?.connected
        ? "running"
        : failed
          ? "failed"
          : off
            ? "off"
            : !up
              ? "server"
              : loaded
                ? "alone"
                : "loading";
  return { phase, proc };
}

/**
 * Starts every run command Daichi isn't running yet (the game and its backend), each on a free
 * port; errors show as a toast. `free` stops what Daichi didn't start on a command's port and
 * starts Daichi's own there.
 */
export function useStartServer() {
  const project = useProjectId();
  const procs = useProcs();
  const proc = useDevProc();
  const busy = useStarting((s) => s.starting);
  // Read fresh: two views asking in the same moment start it once.
  const starting = () => useStarting.getState().starting;
  const run = (calls: Promise<unknown>[]) => {
    useStarting.getState().set(true);
    void Promise.all(calls).finally(() => useStarting.getState().set(false));
  };
  const free = (name = proc?.name) => {
    if (!project || !name || starting()) return;
    run([rpc("proc.free", { project, name }).catch((e: Error) => toast.error(e.message))]);
  };
  const start = () => {
    if (!project || !procs || starting()) return;
    const todo = procs.filter((p) => p.status !== "running");
    if (todo.length === 0) return;
    run(
      todo.map((p) =>
        rpc("proc.start", { project, name: p.name }).catch((e: Error) =>
          toast.error(
            procs.length > 1 ? `${p.name}: ${e.message}` : e.message,
            p.portOpen ? { action: { label: "Stop it", onClick: () => free(p.name) } } : undefined,
          ),
        ),
      ),
    );
  };
  /** Stops every process the game runs (its dev server and any game server beside it). */
  const stop = () => {
    if (!project || !procs) return;
    for (const p of procs.filter((p) => p.status === "running"))
      void rpc("proc.stop", { project, name: p.name }).catch((e: Error) => toast.error(e.message));
  };
  return { start, free, stop, busy };
}

/**
 * The one way the game's server starts on its own, for the shared game and the Scene view alike:
 * each time a view that needs it is on screen, if Daichi's server isn't
 * running (never started, stopped, exited or failed), start it; one try each time, so a failing server
 * doesn't loop (the view's progress card offers Try again). The daemon stops a copy of this game that
 * was started outside Daichi, so Daichi's own takes the port; another program on it is left alone.
 */
export function useAutoServer(shown: boolean) {
  const project = useProjectId();
  const proc = useDevProc();
  const { start } = useStartServer();
  const tried = useRef<string | null>(null);
  const off = !!proc && proc.status !== "running";
  // Coming on screen may try again (one try each time, so a failing server doesn't loop).
  useEffect(() => {
    if (shown) tried.current = null;
  }, [shown]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per game opened or shown while off
  useEffect(() => {
    if (!shown || !project || !off || tried.current === project) return;
    tried.current = project;
    start();
  }, [project, off, shown]);
}

/**
 * Plays a Scenario in the shared game: on a fresh page, so nothing from where it was gets in the
 * way, or, for one marked `quickJump`, in the running game (paused or not), which opens a fresh
 * page itself when the jump fails. With no game running it always loads fresh.
 */
export function playScenarioInGame(
  id: string,
  session: GameSession = "game",
  /** What the user set for it to start with ("Start with"). */
  inputs?: Record<string, unknown>,
  /** Its file says `export const quickJump = true`. */
  quick = false,
) {
  const game = useGame.getState();
  const project = useApp.getState().projectId;
  if (!quick || !project) return game.reload(session, id, inputs);
  game.jump(session, id, inputs);
  void sendLink(project, session, {
    type: "scenario",
    id,
    ...(inputs ? { inputs } : {}),
  }).then((sent) => {
    if (!sent?.delivered && useGame.getState().on[session] === id)
      useGame.getState().reload(session, id, inputs);
  });
}

/**
 * Plays the Game view from a Scenario (`null`: from the game's start), starting the game if it is
 * off. The Game view runs it once the game is connected.
 */
export function useShowScenario(): (id: string | null) => void {
  const { start } = useStartServer();
  return (id) => {
    const { route, navigate } = useApp.getState();
    const play = usePlay.getState();
    if (!play.playing) {
      play.setPlaying(true);
      start();
    }
    const { scenario: _, ...rest } = route.area === "play" ? route.params : {};
    if (id) {
      play.setSide("scenarios");
    } else if (useGame.getState().on.game) useGame.getState().reload("game", null);
    const path = route.area === "play" && route.path[0] === "split" ? route.path : ["game"];
    navigate("play", path, id ? { ...rest, scenario: id } : rest);
  };
}

/** What Play does: shows the game in the Game view, and starts it when it is off. */
export function usePlayGame(session: GameSession = "game"): () => void {
  const project = useProjectId();
  const connected = useSession(session)?.connected;
  const { start } = useStartServer();
  return () => {
    usePlay.getState().setPlaying(true);
    start();
    if (project && connected) void sendLink(project, session, { type: "play" });
  };
}

/** On a screen that waits: a Play button, or what to do about a game with nothing to run yet. */
export function BeforePlay({ session }: { session?: GameSession }) {
  const play = usePlayGame(session);
  return (
    <div className="absolute inset-0 grid place-content-center justify-items-center gap-1 px-6 text-center text-sm">
      {useDevUrl() ? (
        <Button variant="primary" icon={Play} onClick={play}>
          Play the game
        </Button>
      ) : (
        <>
          <p className="font-semibold text-fg">Nothing to play yet</p>
          <p className="text-muted">
            Press Ask Agent and say what to build, or how this game starts.
          </p>
        </>
      )}
    </div>
  );
}

/** Comes in a moment later: between a page that has loaded and a game that joins is a blink. */
export const LATER = "animate-in fade-in delay-1000 fill-mode-backwards";

/** What it says when a page is up and Daichi isn't in it. */
export const ALONE = "Daichi can't see into this game";

/** Why Daichi can't see into a game that plays, and the words for an agent to change that. */
export function useAlone(): { why: string; ask: () => void } {
  const project = useProject();
  const client = project?.config.run.client;
  // The command that the engine itself brings puts Daichi in the page.
  const run = project?.engine.run;
  const theirs = run && "cmd" in run ? run.cmd : undefined;
  const own = client !== undefined && "cmd" in client && client.cmd !== theirs;
  return {
    why: own
      ? "Its page starts with a command of its own, so Daichi isn't in it. The game plays, but Scenarios, Pick and Scene need Daichi to start the page."
      : "Its page loaded, but the game didn't join Daichi. The game's log may say why.",
    ask: () => {
      useDock
        .getState()
        .setDraft(
          own
            ? "Daichi can't see into this game: `run.client` in `.daichi/project.json` starts the page with a `cmd` of its own, so Daichi's link isn't in the page. If the page is on Vite, let Daichi start it (`vite` with the page's folder instead of `cmd`). Then check with `daichi run list` that it runs."
            : "Daichi can't see into this game: its page loads, but the game never joins Daichi. Look at `daichi run logs client` and the page's console, find out why Daichi's link doesn't load, and fix it.",
        );
      useApp.getState().toggleDock(true);
    },
  };
}

/** A card over the game's screen: what is the matter, in words, and what to press. */
export function RunNote({
  title,
  says,
  busy = false,
  children,
  className,
}: {
  title: string;
  says?: string | undefined;
  /** Still on its way: a spinner, no warning. */
  busy?: boolean;
  /** Its buttons. */
  children?: ReactNode;
  className?: string | undefined;
}) {
  return (
    <div
      role={busy ? "status" : "alert"}
      className={cn(
        "pointer-events-auto grid w-[min(340px,90%)] justify-items-center gap-3 rounded-[var(--radius-sheet)] border border-line-2 bg-surface/95 p-4 text-center shadow-float backdrop-blur-md",
        className,
      )}
    >
      <p
        className={cn(
          "flex items-center gap-2 text-sm",
          busy ? "text-muted" : "font-semibold text-fg",
        )}
      >
        {busy ? (
          <Spinner className="shrink-0 text-accent" />
        ) : (
          <CircleAlert className="size-4 shrink-0 text-bad" />
        )}
        {title}
      </p>
      {says ? (
        <p className="selectable line-clamp-4 max-w-full text-xs break-words text-muted">{says}</p>
      ) : null}
      <div className="flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

/** A small "…ing" line with a spinner: what is being waited for. */
export function Waiting({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <span
      role="status"
      className={cn(
        "flex max-w-full items-center gap-2 rounded-full border border-line-2 bg-surface/95 px-3 py-1.5 text-sm text-muted shadow-float backdrop-blur-md",
        className,
      )}
    >
      <Spinner className="shrink-0 text-accent" />
      <span className="truncate">{children}</span>
    </span>
  );
}

/**
 * What shows inside the game's screen while a run gets ready: what it waits for, or, when the
 * server stopped, what happened with Try again and the log. Nothing once the page is up.
 */
export function RunProgress({
  state,
  onRetry,
  onLog,
  className,
}: {
  state: RunState;
  onRetry: () => void;
  onLog: () => void;
  className?: string;
}) {
  const { phase, proc } = state;
  const { free } = useStartServer();
  const engine = useProject()?.engine;
  if (phase === "idle" || phase === "running" || phase === "alone") return null;
  if (phase === "loading") return <Waiting className={className}>Loading the game…</Waiting>;
  const log = (
    <Button size="sm" variant="ghost" icon={ScrollText} onClick={onLog}>
      Show the log
    </Button>
  );
  // A server that runs and never answers looks like one that is still starting: what it said last
  // tells them apart.
  const said = proc?.lines.findLast((line) => line.trim() !== "");
  if (phase === "server")
    return said === undefined ? (
      <Waiting className={className}>Starting the game's server…</Waiting>
    ) : (
      <RunNote busy title="Starting the game's server…" says={said} className={className}>
        {log}
      </RunNote>
    );
  if (proc?.missing && engine?.program) {
    const { page } = engine.program;
    return (
      <RunNote title={`This game needs ${engine.label}`} says={proc.missing} className={className}>
        <Button
          size="sm"
          variant="primary"
          icon={ExternalLink}
          onClick={() => window.open(page, "_blank", "noopener")}
        >
          Get {engine.label}
        </Button>
        <Button size="sm" variant="ghost" icon={RotateCw} onClick={onRetry}>
          Try again
        </Button>
      </RunNote>
    );
  }
  // A server that couldn't start and knows why says so in a line for Daichi.
  const last = proc?.lines.findLast((line) => /^(\[daichi\]|\$) /.test(line));
  const why = phase === "failed" ? /^\[daichi\] (.+)/.exec(last ?? "")?.[1] : undefined;
  // Something Daichi didn't start holds the port Daichi's server would use.
  const taken = phase === "off" && !!proc?.portOpen;
  return (
    <RunNote
      title={
        taken
          ? `Something else is using port ${proc?.port ?? ""}`
          : phase === "off"
            ? "The game's server is off"
            : "The game's server stopped"
      }
      says={why}
      className={className}
    >
      <Button size="sm" variant="primary" icon={RotateCw} onClick={onRetry}>
        {taken ? "Start Daichi's" : phase === "off" ? "Start it" : "Try again"}
      </Button>
      {taken ? (
        <Button size="sm" variant="ghost" onClick={() => free()}>
          Stop the other one
        </Button>
      ) : null}
      {log}
    </RunNote>
  );
}
