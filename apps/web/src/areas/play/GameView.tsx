import { type ReactNode, useEffect, useState } from "react";
import { useCan, useCopies, useJoins } from "@/data/engine";
import { useContent, useProject, useProjectId } from "@/data/project";
import { Button, FloatBar, FloatDivider, IconButton, Select, Spinner } from "@/kit";
import {
  AlertTriangle,
  CrosshairIcon,
  ExternalLink,
  Gauge,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  Smartphone,
  Sparkles,
  Square,
  StepForward,
  Volume2,
  VolumeX,
  X,
} from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { type GameSession, useGame } from "@/stores/game";
import { usePlay } from "@/stores/play";
import {
  seeTeaching,
  TeachButton,
  TeacherButton,
  type Teaching,
  useTeaching,
} from "../shared/engine/Teach";
import { CaptureButtons, useRecordingFollowsTab } from "./Capture";
import { useDevProc } from "./DevServer";
import { CAN_MUTE, type Zoom } from "./GameFrame";
import {
  deviceFromParams,
  sendLink,
  sharedGameSrc,
  useDevUrl,
  usePlayParams,
  useSession,
} from "./link";
import { ALONE, LATER, useAlone, useRunState, useShowScenario, useStartServer } from "./RunState";
import { GameSlot } from "./SharedGame";

/*
 * The standard Game view (doc 05, doc 18): the one running game (`SharedGame`, placed over a
 * `GameSlot`) with the same transport, tools and device everywhere it shows. A tab builds its
 * Game view from these and adds only what is its own.
 */

const SPEEDS = ["0.25", "0.5", "1", "2", "4"];

/** Play's device, zoom and safe area (shared by every Game and Scene view). */
export function useGameDevice() {
  const project = useProject();
  const params = usePlayParams();
  return {
    device: deviceFromParams(project?.devices ?? [], params),
    zoom: (params.zoom as Zoom | undefined) ?? "fit",
    safeOn: params.safe !== "0",
  };
}

/** Sets Play's params from any tab (the device is the same wherever the game shows). */
export function useSetPlayParams() {
  const area = useApp((s) => s.route.area);
  const setParams = useApp((s) => s.setParams);
  const setAreaParams = useApp((s) => s.setAreaParams);
  return (p: Record<string, string | undefined>) =>
    area === "play" ? setParams(p) : setAreaParams("play", p);
}

/**
 * Play's transport, like an engine's play mode: Play starts the game (its server first when it is
 * off) and turns into Stop; Restart and Open in browser work on any game; Pause, Step a frame and
 * the speed where the engine can.
 */
export function GameTransport({ session = "game" }: { session?: GameSession }) {
  const projectId = useProjectId();
  const devUrl = useDevUrl();
  const play = usePlay();
  const can = useCan();
  const game = useSession(session);
  if (!projectId) return null;
  const send = (msg: Parameters<typeof sendLink>[2]) => void sendLink(projectId, session, msg);
  const live = play.playing && !!game?.connected;
  const paused = game?.status?.paused ?? false;
  return (
    <div className="flex items-center gap-0.5 rounded-[var(--radius-control)] border border-line bg-bg-2 p-0.5">
      <PlayButton session={session} />
      {can("pause") ? (
        <IconButton
          size="sm"
          icon={Pause}
          label={paused ? "Resume" : "Pause"}
          active={live && paused}
          disabled={!live}
          className="h-6 w-[30px]"
          onClick={() => send({ type: paused ? "play" : "pause" })}
        />
      ) : null}
      {can("step") ? (
        <IconButton
          size="sm"
          icon={StepForward}
          label="Step one frame"
          disabled={!live}
          className="h-6 w-[30px]"
          onClick={() => send({ type: "step" })}
        />
      ) : null}
      <span className="mx-0.5 h-4 w-px bg-line" />
      <IconButton
        size="sm"
        icon={RefreshCw}
        label="Restart the game"
        disabled={!devUrl || !play.playing}
        className="h-6 w-[30px]"
        onClick={() => useGame.getState().reload(session)}
      />
      {can("speed") ? (
        <Select
          size="sm"
          label="Speed"
          value={String(play.timescale)}
          onChange={(v) => play.setTimescale(Number(v))}
          options={SPEEDS.map((v) => ({ value: v, label: `${v}×` }))}
        />
      ) : null}
      <span className="mx-0.5 h-4 w-px bg-line" />
      <OpenInBrowser url={devUrl} />
    </div>
  );
}

/**
 * Opens the game on its own in the system browser. When the game's server is off it starts it
 * and opens the page once the server answers.
 */
function OpenInBrowser({ url }: { url: string | null }) {
  const proc = useDevProc();
  const { start } = useStartServer();
  const [waiting, setWaiting] = useState(false);
  // Without a known process (a URL-only run command) the page counts as up.
  const up = proc ? proc.status === "running" && proc.portOpen : true;
  const failed = proc?.status === "failed" || proc?.status === "exited";
  useEffect(() => {
    if (!waiting || !url) return;
    if (up) {
      window.open(url, "_blank", "noopener");
      setWaiting(false);
    } else if (failed) setWaiting(false);
  }, [waiting, up, failed, url]);
  return (
    <IconButton
      size="sm"
      icon={ExternalLink}
      label={waiting ? "Opens in the browser once the server answers" : "Open in browser"}
      disabled={waiting || !url}
      className="h-6 w-[30px]"
      onClick={() => {
        if (!url) return;
        if (up) {
          window.open(url, "_blank", "noopener");
          return;
        }
        setWaiting(true);
        start();
      }}
    />
  );
}

/**
 * The game's Play/Stop button. Play starts the game's server when it is off; the Game view then
 * shows each step until the game runs. A game with nothing to run yet shows it greyed out.
 */
function PlayButton({ session }: { session: GameSession }) {
  const projectId = useProjectId();
  const devUrl = useDevUrl();
  const game = useSession(session);
  const play = usePlay();
  const { start, stop, busy } = useStartServer();
  if (!projectId) return null;
  const on = !!devUrl && play.playing;
  const toggle = () => {
    if (on) {
      play.setPlaying(false);
      stop();
      return;
    }
    play.setPlaying(true);
    start();
    if (game?.connected) void sendLink(projectId, session, { type: "play" });
  };
  return (
    <IconButton
      size="sm"
      icon={on ? Square : Play}
      label={on ? "Stop" : "Play"}
      disabled={busy || !devUrl}
      className={cn(
        "h-6 w-[30px]",
        on
          ? "bg-accent text-accent-fg hover:bg-accent hover:text-accent-fg"
          : "text-accent hover:text-accent",
      )}
      onClick={toggle}
    />
  );
}

/** Pick: the next click in the game selects what is there instead of playing (Esc: never mind). */
function PickButton() {
  const { picking, setPicking } = usePlay();
  useEffect(() => {
    if (!picking) return;
    const off = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPicking(false);
    };
    window.addEventListener("keydown", off);
    return () => {
      window.removeEventListener("keydown", off);
      setPicking(false);
    };
  }, [picking, setPicking]);
  return (
    <IconButton
      icon={CrosshairIcon}
      label={
        picking ? "Now click a thing in the game" : "Pick a thing in the game to see its values"
      }
      active={picking}
      onClick={() => setPicking(!picking)}
    />
  );
}

/** What there is to say over the game, and what to press: below the words when it is narrow. */
function SaysBar({
  icon,
  says,
  title,
  className,
  children,
}: {
  icon: ReactNode;
  says: string;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <FloatBar
      className={cn("static mx-auto max-w-full flex-wrap justify-center gap-x-2 pl-2.5", className)}
    >
      <span className="flex min-w-0 items-center gap-1.5 py-0.5">
        {icon}
        <span role="status" title={title} className="min-w-0 text-sm font-semibold text-fg">
          {says}
        </span>
      </span>
      <span className="flex items-center gap-1">{children}</span>
    </FloatBar>
  );
}

/** Over a game that plays without Daichi in it, where Daichi could be: what that means, and why. */
function AloneBar() {
  const { why, ask } = useAlone();
  return (
    <SaysBar
      icon={<AlertTriangle aria-hidden className="size-3.5 shrink-0 text-warn" />}
      says={ALONE}
      title={why}
      className={LATER}
    >
      <Button size="sm" variant="ghost" icon={Sparkles} title={why} onClick={ask}>
        Ask the agent to fix it
      </Button>
    </SaysBar>
  );
}

/** Over a game whose engine Daichi doesn't know yet: what to do about it, then how that goes. */
function TeachBar({ teaching }: { teaching: Teaching }) {
  const { at, says, scenario } = teaching;
  const play = useShowScenario();
  return (
    <SaysBar
      says={says}
      icon={
        at === "working" ? (
          <Spinner className="shrink-0 text-iris-2" />
        ) : at === "stopped" ? (
          <AlertTriangle aria-hidden className="size-3.5 shrink-0 text-warn" />
        ) : (
          <Sparkles aria-hidden className="size-3.5 shrink-0 text-iris-2" />
        )
      }
    >
      {at === "unknown" ? (
        <TeachButton>Teach it</TeachButton>
      ) : at === "moment" ? (
        <Button
          size="sm"
          variant="primary"
          icon={Play}
          onClick={() => {
            seeTeaching(teaching);
            play(scenario ?? null);
          }}
        >
          Play it
        </Button>
      ) : at === "done" ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            seeTeaching(teaching);
            useApp.getState().navigate("settings", ["project"]);
          }}
        >
          See what works
        </Button>
      ) : (
        <TeacherButton {...teaching} />
      )}
      {at === "asks" || at === "stopped" || at === "done" ? (
        <IconButton size="sm" icon={X} label="Close" onClick={() => seeTeaching(teaching)} />
      ) : null}
    </SaysBar>
  );
}

/** The device (screen size) the game runs at: Play's, from any tab. */
export function DeviceSelect({
  custom = true,
  display,
  className,
}: {
  custom?: boolean;
  /** What the closed control shows instead of the device's name. */
  display?: ReactNode;
  className?: string;
}) {
  const project = useProject();
  const params = usePlayParams();
  const setParams = useSetPlayParams();
  const list = project?.devices ?? [];
  return (
    <Select
      size="sm"
      label="Device"
      display={display}
      {...(className ? { className } : {})}
      value={
        params.device === "custom" && custom
          ? "custom"
          : (list.find((d) => d.id === params.device)?.id ?? list[0]?.id ?? "custom")
      }
      onChange={(d) => setParams({ device: d })}
      options={[
        ...list.map((d) => ({
          value: d.id,
          label: d.name,
          hint: `${d.width}×${d.height} @${d.dpr}x`,
        })),
        ...(custom ? [{ value: "custom", label: "Custom…" }] : []),
      ]}
    />
  );
}

/** Play's device in the toolbar: the device (or a custom size) and its size. Landscape sits on the canvas. */
export function DevicePicker() {
  const params = usePlayParams();
  const setParams = useSetPlayParams();
  const { device } = useGameDevice();
  if (!device) return null;
  return (
    <>
      <Smartphone aria-hidden className="size-3.5 text-faint" />
      <DeviceSelect
        display={
          params.device === "custom" ? undefined : (
            <span className="flex items-center gap-2">{device.name}</span>
          )
        }
      />
      {params.device === "custom" ? (
        <span className="flex items-center gap-1 text-2xs text-muted">
          {(["w", "h", "dpr"] as const).map((k) => (
            <input
              key={k}
              aria-label={k}
              defaultValue={params[k] ?? (k === "w" ? "390" : k === "h" ? "844" : "2")}
              onBlur={(e) => setParams({ [k]: e.target.value })}
              className="h-6 w-12 rounded-[var(--radius-control)] border border-line bg-bg-2 px-1 font-mono"
            />
          ))}
        </span>
      ) : null}
    </>
  );
}

/** Turns Play's device between portrait and landscape (a canvas tool, top left). */
export function LandscapeButton() {
  const params = usePlayParams();
  const setParams = useSetPlayParams();
  const land = params.land === "1";
  return (
    <IconButton
      icon={RotateCw}
      label={land ? "Portrait" : "Landscape"}
      active={land}
      onClick={() => setParams({ land: land ? undefined : "1" })}
    />
  );
}

/**
 * The Game view (doc 28): the shared game over a slot, with landscape, safe area, Stats and the
 * tab's own `tools` floating top left, the tab's `banner` in the middle, safe area, mute and pop-out
 * top right, in one row that wraps when the view is narrow; the canvas pans and zooms (PanZoom).
 * Before Play, and for a game with nothing to run yet, the device shows blank; while starting, the
 * game's slot shows each step.
 */
export function GameView({
  owner,
  session = "game",
  active,
  tools,
  banner,
  selected = null,
  tab = "game",
  className,
}: {
  owner: string;
  /** The tab it shows in (`game`): a clip records only while it shows. */
  tab?: string;
  /** Which shared game shows here. */
  session?: GameSession;
  active: boolean;
  tools?: ReactNode;
  /** Shown between the left and right bars, e.g. which Scenario is playing. */
  banner?: ReactNode;
  /** A node to outline. */
  selected?: string | null;
  className?: string;
}) {
  const projectId = useProjectId();
  const devUrl = useDevUrl();
  const params = usePlayParams();
  const setParams = useSetPlayParams();
  const play = usePlay();
  const { device, zoom, safeOn } = useGameDevice();
  const src = sharedGameSrc(devUrl, useProject(), device, params);
  const ready = !!projectId && !!device;
  const game = useSession(session);
  const can = useCan();
  const joins = useJoins();
  const copies = useCopies();
  const live = !!game?.connected;
  const { phase } = useRunState(session, play.playing);
  // Only Daichi's own screens keep clear of a phone's edges.
  const screens = useContent()?.some((i) => i.kind === "ui") && can("content");
  const playing = !!devUrl && play.playing;
  const alone = playing && joins && phase === "alone";
  const teaching = useTeaching();
  const shown = ready && playing && active;
  useRecordingFollowsTab(shown ? { session, tab } : null);
  return (
    <div className={cn("relative flex min-w-0 flex-1 flex-col", className)}>
      {/* The game itself is shared (SharedGame): it is placed over this slot. */}
      <div className="flex min-h-0 min-w-0 flex-1">
        {ready ? (
          <GameSlot
            owner={owner}
            session={session}
            active={active}
            zoom={zoom}
            selected={selected}
            stats={play.stats}
            waitForPlay
            className="relative min-h-0 min-w-0 flex-1 bg-chrome"
          />
        ) : null}
      </div>
      {ready && active ? (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-start gap-2 *:pointer-events-auto">
          {/* Landscape works before Play too: the game starts the way it will show. */}
          <FloatBar className="static">
            <LandscapeButton />
            {playing && live ? (
              <>
                <FloatDivider />
                {screens ? (
                  <IconButton
                    icon={Smartphone}
                    label="Safe area"
                    active={safeOn}
                    onClick={() => setParams({ safe: safeOn ? "0" : undefined })}
                  />
                ) : null}
                <IconButton
                  icon={Gauge}
                  label="Stats"
                  active={play.stats}
                  onClick={() => play.setStats(!play.stats)}
                />
                {can("pick") ? <PickButton /> : null}
                {tools}
              </>
            ) : null}
          </FloatBar>
          {banner ??
            (teaching && !(alone && teaching.at === "done") ? (
              <TeachBar teaching={teaching} />
            ) : alone ? (
              <AloneBar />
            ) : null)}
          {playing ? (
            <FloatBar className="static ml-auto">
              {live && (can("capture") || can("record")) ? (
                <>
                  <CaptureButtons session={session} tab={tab} />
                  <FloatDivider />
                </>
              ) : null}
              {CAN_MUTE ? (
                <>
                  <IconButton
                    icon={play.muted ? VolumeX : Volume2}
                    label={play.muted ? "Unmute" : "Mute"}
                    onClick={() => play.setMuted(!play.muted)}
                  />
                  <FloatDivider />
                </>
              ) : null}
              {src && device && copies ? (
                <IconButton
                  icon={ExternalLink}
                  label="Pop out at true size"
                  onClick={() =>
                    window.open(
                      src.replace("session%3Dgame", "session%3Dpopout"),
                      "daichi-game",
                      `width=${device.width},height=${device.height}`,
                    )
                  }
                />
              ) : null}
            </FloatBar>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
