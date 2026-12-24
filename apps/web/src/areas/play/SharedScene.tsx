import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useCan, useCopies, useSnap, useStage, useUnit } from "@/data/engine";
import {
  topics,
  useContent,
  usePartPush,
  useProject,
  useProjectId,
  useThumbs,
} from "@/data/project";
import { useRpc } from "@/data/queries";
import { useTopic } from "@/data/topics";
import { runJob } from "@/dock/ask";
import type { ScenariosState } from "@/generated/ScenariosState";
import { Button, FloatBar, FloatDivider, IconButton, Menu, Select } from "@/kit";
import {
  Grid3x3,
  Hand,
  Move,
  Play,
  RotateCw,
  Scaling,
  Smartphone,
  Sparkles,
  SquareDashed,
} from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { type PlayTool, usePlay } from "@/stores/play";
import { activeSceneSlot, type SceneSlot, useScene } from "@/stores/scene";
import { ServerLog } from "./DevServer";
import { GameFrame, scaleFor, useBox } from "./GameFrame";
import { LandscapeButton } from "./GameView";
import { dragNote, writableKeys } from "./inspector/site";
import { useAsk, useSite } from "./inspector/useSite";
import {
  deviceFromParams,
  gameUrl,
  sendLink,
  stageUrl,
  THE_GAME,
  targetOf,
  useContentFile,
  useDevUrl,
  useFileOf,
  usePlayParams,
  useSession,
} from "./link";
import {
  ALONE,
  LATER,
  RunNote,
  RunProgress,
  useAlone,
  useAutoServer,
  usePageLoad,
  useRunState,
  useShowScenario,
  useStartServer,
  Waiting,
} from "./RunState";
import { scenarioPicture } from "./ScenarioTiles";
import { useSlotBox } from "./SharedGame";
import { scenarioName } from "./scenarios/model";

/** A URL with one more query parameter. */
const withQuery = (url: string, q: string) => `${url}${url.includes("?") ? "&" : "?"}${q}`;

export const TOOLS: { tool: PlayTool; icon: typeof Hand; label: string; key: string }[] = [
  { tool: "hand", icon: Hand, label: "Hand (pan, wheel zooms)", key: "Q" },
  { tool: "move", icon: Move, label: "Move", key: "W" },
  { tool: "rotate", icon: RotateCw, label: "Rotate", key: "E" },
  { tool: "scale", icon: Scaling, label: "Scale", key: "R" },
  { tool: "rect", icon: SquareDashed, label: "Rect (resize by edges and corners)", key: "T" },
];

/**
 * The one Scene view every tab shares (doc 05): a scene, actor or layout open in the game's
 * editor (link session `scene`). It is mounted once, beside the areas, and placed over the active
 * `SceneSlot`, like `SharedGame`; the slot says what to open. Selection, tool, snap and grid live
 * in the Play store, so the hierarchy and inspector beside any slot read the same state.
 */
export function SharedScene() {
  const projectId = useProjectId();
  const devUrl = useDevUrl();
  const project = useProject();
  const slots = useScene((s) => s.slots);
  const overlays = usePlay((s) => s.overlays);
  const session = useSession("scene");
  const host = useRef<HTMLDivElement>(null);
  const slot = activeSceneSlot(slots);
  // The last slot shown: the editor stays loaded while no tab shows it.
  const [last, setLast] = useState<SceneSlot | null>(null);
  if (slot && slot !== last) setLast(slot);
  // Once Play is open, a game with Scenarios gets its game ready here, hidden and on no Scenario
  // yet, so the first one picked loads quicker.
  const area = useApp((s) => s.route.area);
  const scenarios = useTopic<ScenariosState>(
    projectId ? topics.part(projectId, "scenarios") : null,
  );
  const params = usePlayParams();
  const copies = useCopies();
  const [warm, setWarm] = useState(false);
  if (!warm && area === "play" && (scenarios?.scenarios.length ?? 0) > 0) setWarm(true);
  // A game that can be open only once is loaded here only while it shows here.
  const at: Omit<SceneSlot, "el" | "active"> | null =
    slot ??
    (copies ? last : null) ??
    (warm && copies
      ? {
          target: THE_GAME,
          device: deviceFromParams(project?.devices ?? [], params),
          state: undefined,
          safeOn: params.safe !== "0",
          zoom: "fit",
        }
      : null);
  const box = useSlotBox(host, slot?.el);
  useCanvasSync(projectId, session?.joined);

  const target = targetOf(at?.target);
  const layout = target?.mode === "layout";
  // A Scenario is the real game on the device, paused with its editor once the Scenario has run.
  const scenario = target?.mode === "scenario";
  const device = at?.device;
  const items = useContent();
  // A content file may name the Scenario that shows it in the game.
  const fileOf = useFileOf();
  const file =
    target && target.mode !== "scenario"
      ? fileOf(target.mode === "layout" ? "ui" : target.mode, target.id)
      : null;
  const see = useRpc("content.see", projectId && file ? { project: projectId, file } : null).data
    ?.scenarios;
  // Asked again when the file names another Scenario, and when the Scenarios change.
  const named = useContentFile(file)?.see;
  const client = useQueryClient();
  const askSee = () => void client.invalidateQueries({ queryKey: ["content.see"] });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `named` is the trigger
  useEffect(askSee, [named]);
  usePartPush("scenarios", askSee);
  const stateNames = (layout ? items?.find((i) => i.ref === at?.target)?.states : undefined) ?? [];
  const state = at?.state && stateNames.includes(at.state) ? at.state : undefined;

  // A state swap doesn't need a reload: the runtime replaces the sample data.
  const joined = session?.joined;
  useEffect(() => {
    if (joined && layout && projectId)
      void sendLink(projectId, "scene", {
        type: "state",
        layout: target.id,
        state: state ?? "default",
      });
  }, [layout, projectId, target?.id, state, joined]);

  const safe = (layout || scenario) && device && at?.safeOn ? device.safe : undefined;
  // An engine with a stage of its own draws a scene, actor or screen from its file there, with the
  // device's screen outlined (what the player sees); no game server is needed. Any other shows it
  // in the game's page. A Scenario, and a scene written as code (`.scene.ts`), need the game.
  const stage = useStage();
  const framed = stage ? device : undefined;
  const staged = layout ? framed : undefined;
  const codeScene =
    target?.mode === "scene" &&
    /\.scene\.[cm]?[jt]sx?$/.test(items?.find((i) => i.ref === at?.target)?.path ?? "");
  const onStage = stage && !!target && !scenario && !codeScene;
  // Each Scenario loads a fresh page on it (`?scenario=`), so nothing from the last one stays.
  const key = `${onStage ? "stage" : "game"}|${at?.target}|${layout || scenario || framed ? `${device?.id}~${device?.width}x${device?.height}` : ""}|${safe?.join(",") ?? ""}`;
  const loaded = useRef<{ key: string; src: string } | null>(null);
  // Which page it is depends on the engine: not before the project is there.
  if ((devUrl || onStage) && project && projectId && target && loaded.current?.key !== key) {
    const page = (p: Parameters<typeof gameUrl>[2]) =>
      onStage ? stageUrl(project, p) : gameUrl(devUrl ?? "", project, p);
    loaded.current = {
      key,
      src: page(
        target.mode === "scenario"
          ? {
              mode: "game",
              session: "scene",
              scenario: target.id,
              edit: true,
              ...(device ? { device: device.id } : {}),
              ...(safe ? { safe } : {}),
            }
          : {
              mode: target.mode,
              session: "scene",
              ...(target.mode === "scene" ? { scene: target.id } : { id: target.id }),
              ...(state ? { state } : {}),
              ...(layout && device ? { device: device.id } : {}),
              ...(safe ? { safe } : {}),
              ...(framed ? { frame: [framed.width, framed.height] as [number, number] } : {}),
            },
      ),
    };
  }

  const run = useRunState("scene", !!at && !!target);
  const onLoad = usePageLoad("scene", loaded.current?.src ?? "");
  const stageFailed = useStageFailed(host, loaded.current?.src);
  useAutoServer(!!slot && !!project && !onStage);
  const { start } = useStartServer();
  const alone = useAlone();
  const edits = useCan()("edit");
  const selected = usePlay((s) => s.selected);
  const [log, setLog] = useState(false);
  const thumbs = useThumbs();
  const firstDevice = project?.devices[0];
  // The scene's last saved picture shows while the live one gets ready.
  const thumbKey =
    target && (target.mode === "scene" || target.mode === "actor") && firstDevice
      ? `${target.mode}~${target.id}@cut.${firstDevice.id}`
      : "";
  const thumbAt = thumbKey ? thumbs?.shots[thumbKey] : undefined;
  // A Scenario's picture (its approved look, else its last replay) shows while the game gets there.
  const scenarioPic =
    scenario && projectId
      ? scenarioPicture(
          projectId,
          scenarios?.scenarios.find((s) => s.id === target.id),
        )
      : undefined;
  const placeholder =
    scenarioPic ??
    (thumbAt !== undefined && projectId
      ? withQuery(fileUrl(projectId, `${thumbs?.dir}/${thumbKey}.png`), `t=${thumbAt}`)
      : undefined);

  if (!at || !target || !loaded.current || !projectId) return <div ref={host} hidden />;
  const shown = !!slot && !!box;
  // The stage needs no server, and has joined as soon as it can draw.
  const up = onStage ? !!session?.connected : run.phase === "running";
  // A Scenario shows once its game stands still on it, never while it gets there.
  const ready =
    up && (!scenario || (!!session?.status?.paused && session.status.scenario === target.id));
  const opened = session?.opened;
  const notThere =
    up && scenario && opened?.id === target.id && !opened.ok ? (opened.reason ?? "") : undefined;
  const place =
    scenario && target.id
      ? scenarioName(scenarios?.scenarios.find((s) => s.id === target.id) ?? { id: target.id })
      : undefined;
  const pane = { w: box?.width ?? 800, h: box?.height ?? 600 };
  const phone = (layout && !staged) || scenario ? device : undefined;
  const frame = (frameScale: number) => (
    <GameFrame
      title="Scene view"
      src={loaded.current?.src ?? ""}
      width={w}
      height={h}
      fluid={!phone}
      scale={frameScale}
      bezel={!scenario && !!phone && phone.kind !== "desktop"}
      flat={scenario}
      session={session}
      // The engine's editor marks it in the picture itself.
      selected={edits ? null : selected}
      onLoad={onLoad}
      safe={phone ? phone.safe : undefined}
      showSafe={!!phone && !scenario && overlays.safe && at.safeOn}
      showBounds={overlays.bounds}
      showLint={overlays.lint}
      onDrop={(actor, x, y) => void sendLink(projectId, "scene", { type: "drop", actor, x, y })}
    />
  );
  const w = phone ? phone.width : Math.max(320, Math.round(pane.w - 24));
  const h = phone ? phone.height : Math.max(240, Math.round(pane.h - 24));
  const scale = phone ? scaleFor(at.zoom, pane, w, h) : 1;
  return (
    <div
      ref={host}
      aria-hidden={!shown}
      className={
        shown
          ? "absolute z-10 grid place-items-center overflow-auto bg-bg-2"
          : "pointer-events-none invisible absolute"
      }
      style={box ?? { left: 0, top: 0, width: 1, height: 1 }}
    >
      {scenario ? (
        <ScenarioStage width={w} height={h} target={target.id} rects={session?.rects}>
          {frame}
        </ScenarioStage>
      ) : (
        frame(scale)
      )}
      {shown && !ready ? (
        <div className="absolute inset-0 grid place-items-center bg-bg">
          {placeholder ? (
            <img
              alt=""
              src={placeholder}
              className="absolute inset-0 m-auto max-h-[calc(100%-48px)] max-w-[calc(100%-48px)] object-contain opacity-60"
            />
          ) : null}
          {onStage ? (
            stageFailed !== undefined ? (
              <RunNote title="Couldn't open this" says={stageFailed} className="relative" />
            ) : (
              <Waiting className="relative">Opening it…</Waiting>
            )
          ) : run.phase === "alone" ? (
            <RunNote title={ALONE} says={alone.why} className={cn("relative", LATER)}>
              <Button size="sm" variant="iris" icon={Sparkles} onClick={alone.ask}>
                Ask the agent to fix it
              </Button>
            </RunNote>
          ) : run.phase !== "running" ? (
            <RunProgress
              state={run}
              onRetry={start}
              onLog={() => setLog(true)}
              className="relative"
            />
          ) : notThere !== undefined ? (
            <RunNote
              title={place ? `Couldn't open ${place}` : "The game didn't start"}
              says={notThere}
              className="relative"
            >
              <Button
                size="sm"
                variant="primary"
                icon={RotateCw}
                onClick={() => void sendLink(projectId, "scene", { type: "reload-page" })}
              >
                Try again
              </Button>
            </RunNote>
          ) : (
            <Waiting className="relative">
              {place ? `Going to ${place}…` : "Waiting for the game to start…"}
            </Waiting>
          )}
        </div>
      ) : null}
      <ServerLog open={log} onOpenChange={setLog} />
      {shown ? (
        <FloatingTools
          projectId={projectId}
          layout={layout}
          scenario={scenario ? target.id : undefined}
          onDevice={!!phone || !!framed}
          see={file ? (see ?? []) : undefined}
        />
      ) : null}
      {shown ? <DragNote /> : null}
    </div>
  );
}

/** Why Daichi's stage couldn't draw the file it was opened for (`stage/main.ts`), if it couldn't. */
function useStageFailed(
  host: React.RefObject<HTMLElement | null>,
  src: string | undefined,
): string | undefined {
  const [failed, setFailed] = useState<{ src: string | undefined; why: string }>();
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const { type, failed: why } = (e.data ?? {}) as { type?: string; failed?: string };
      if (type !== "daichi-stage" || !why) return;
      if (e.source === host.current?.querySelector("iframe")?.contentWindow)
        setFailed({ src, why });
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [host, src]);
  return failed?.src === src ? failed?.why : undefined;
}

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 8;
/** The scene grid's step (world px), doubled while it is drawn tighter than `GRID_MIN`, as in a scene. */
const GRID = 64;
const GRID_MIN = 12;

/**
 * A Scenario's game on a stage that looks and handles like a scene's (doc 29): the game stays at
 * the device's size (so it lays out as the player sees it), outlined as a scene outlines the
 * device's screen, and the grid around it pans and zooms. The hand tool, space or a
 * middle/right drag pans and the wheel zooms at the pointer, over the game too (its editor
 * passes them on as `daichi-stage`); a click on the empty stage clears the selection; F and Frame
 * selection centre the selection.
 */
function ScenarioStage({
  width,
  height,
  target,
  rects,
  children,
}: {
  width: number;
  height: number;
  target: string;
  rects: Record<string, { x: number; y: number; w: number; h: number }> | undefined;
  children: (scale: number) => ReactNode;
}) {
  const projectId = useProjectId();
  const [ref, box] = useBox<HTMLDivElement>();
  const tool = usePlay((s) => s.tool);
  const grid = usePlay((s) => s.overlays.grid);
  const selected = usePlay((s) => s.selected);
  const frameTick = usePlay((s) => s.frameTick);
  // Fitted as a scene fits the device's screen: a small margin around it.
  const fit = Math.max(MIN_ZOOM, Math.min(box.w / (width * 1.1), box.h / (height * 1.1), MAX_ZOOM));
  const [view, setView] = useState<{ zoom: number; x: number; y: number } | null>(null);
  const scale = view?.zoom ?? fit;
  const left = (box.w - width * scale) / 2 + (view?.x ?? 0);
  const top = (box.h - height * scale) / 2 + (view?.y ?? 0);
  const [space, setSpace] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [panning, setPanning] = useState(false);

  // Another Scenario starts framed again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on a new Scenario
  useEffect(() => setView(null), [target]);

  const pan = (dx: number, dy: number) =>
    setView((v) => ({ zoom: v?.zoom ?? fit, x: (v?.x ?? 0) + dx, y: (v?.y ?? 0) + dy }));
  /** Zooms by `k` keeping the stage point (`px`, `py`) still. */
  const zoomAt = (k: number, px: number, py: number) =>
    setView((v) => {
      const from = v?.zoom ?? fit;
      const to = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, from * k));
      const r = to / from;
      const cx = px - box.w / 2;
      const cy = py - box.h / 2;
      const x = v?.x ?? 0;
      const y = v?.y ?? 0;
      return { zoom: to, x: cx - (cx - x) * r, y: cy - (cy - y) * r };
    });
  /** Centres the selection (canvas CSS px), zoomed to fit it with room around. */
  const frameSelection = () => {
    const r = selected ? rects?.[selected] : undefined;
    if (!r) return setView(null);
    const z = Math.min(
      MAX_ZOOM,
      Math.max(MIN_ZOOM, Math.min(box.w / (r.w * 2.5 || 1), box.h / (r.h * 2.5 || 1))),
    );
    setView({
      zoom: z,
      x: (width / 2 - (r.x + r.w / 2)) * z,
      y: (height / 2 - (r.y + r.h / 2)) * z,
    });
  };
  const frameRef = useRef(frameSelection);
  frameRef.current = frameSelection;
  useEffect(() => {
    if (frameTick) frameRef.current();
  }, [frameTick]);

  // The game's editor passes its wheel, pans and F on (iframe CSS px).
  const live = useRef({ pan, zoomAt, left, top, scale });
  live.current = { pan, zoomAt, left, top, scale };
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const el = ref.current;
      const d = e.data as {
        type?: string;
        pan?: [number, number];
        zoom?: number;
        at?: [number, number];
        frame?: boolean;
      };
      if (!el || d?.type !== "daichi-stage") return;
      if (e.source !== el.querySelector("iframe")?.contentWindow) return;
      const l = live.current;
      if (d.pan) l.pan(d.pan[0] * l.scale, d.pan[1] * l.scale);
      if (d.zoom && d.at) l.zoomAt(d.zoom, l.left + d.at[0] * l.scale, l.top + d.at[1] * l.scale);
      if (d.frame) frameRef.current();
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [ref]);

  // Space held over the stage pans, as in a scene.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement)) setSpace(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpace(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const handOn = tool === "hand" || space;
  let step = GRID * scale;
  while (step < GRID_MIN) step *= 2;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a pointer stage (pan and zoom); F and the bar's buttons are the keyboard path
    <div
      ref={ref}
      className={`absolute inset-0 touch-none overflow-hidden bg-stage ${handOn || panning ? (panning ? "cursor-grabbing" : "cursor-grab") : ""}`}
      style={
        grid
          ? {
              backgroundImage:
                "linear-gradient(var(--stage-grid) 1px, transparent 1px), linear-gradient(90deg, var(--stage-grid) 1px, transparent 1px)",
              backgroundSize: `${step}px ${step}px`,
              backgroundPosition: `${left}px ${top}px`,
            }
          : undefined
      }
      onWheel={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        // As in a scene: the hand, space or a middle/right drag pans; a click on the empty stage
        // with another tool clears the selection; over the game the editor has it (the cover
        // below is the hand's).
        if (e.button === 0 && !handOn) {
          if (e.target === e.currentTarget && projectId) {
            usePlay.getState().setSelected(null);
            void sendLink(projectId, "scene", { type: "select", id: null });
          }
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY };
        setPanning(true);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        pan(e.clientX - d.x, e.clientY - d.y);
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => {
        drag.current = null;
        setPanning(false);
      }}
    >
      {/* The device's screen, outlined as a scene outlines it. */}
      <div className="absolute ring-[1.5px] ring-stage-frame" style={{ left, top }}>
        {children(scale)}
        {/* The hand covers the game so a drag pans instead of editing. */}
        {handOn ? <div className="absolute inset-0" /> : null}
      </div>
    </div>
  );
}

/**
 * The editor and Daichi agree on selection, tool, space, snap and grid: changes made in the
 * canvas land in the Play store, and the store's are sent to the canvas (again on reconnect).
 */
function useCanvasSync(projectId: string | null, joined: number | undefined) {
  const scene = useSession("scene");
  const selected = usePlay((s) => s.selected);
  const node = scene?.tree.find((n) => n.id === selected);
  // The editor has handles only for what Daichi can write where code made the thing.
  const keys = writableKeys(useSite(node, scene?.props));
  const id = node && "code" in node.source ? node.id : undefined;
  const writable = id && keys ? JSON.stringify({ type: "writable", id, keys }) : undefined;
  useEffect(() => {
    if (joined && projectId && writable) void sendLink(projectId, "scene", JSON.parse(writable));
  }, [projectId, writable, joined]);
  const tool = usePlay((s) => s.tool);
  const snap = useSnap();
  const space = usePlay((s) => s.space);
  const grid = usePlay((s) => s.overlays.grid);
  const canvasSelected = scene?.selected;
  const canvasTool = scene?.tool;
  const canvasSpace = scene?.space;
  useEffect(() => {
    if (canvasSpace === "local" || canvasSpace === "world")
      usePlay.getState().setSpace(canvasSpace);
  }, [canvasSpace]);
  useEffect(() => {
    if (canvasSelected !== undefined) usePlay.getState().setSelected(canvasSelected);
  }, [canvasSelected]);
  useEffect(() => {
    if (canvasTool) usePlay.getState().setTool(canvasTool as PlayTool);
  }, [canvasTool]);
  useEffect(() => {
    if (joined && projectId) void sendLink(projectId, "scene", { type: "tool", tool, snap, space });
  }, [projectId, tool, snap, space, joined]);
  useEffect(() => {
    if (joined && projectId) void sendLink(projectId, "scene", { type: "grid", show: grid });
  }, [projectId, grid, joined]);
}

/** Under the picture: why what is selected has no handles for the tool, or not all of them. */
function DragNote() {
  const scene = useSession("scene");
  const selected = usePlay((s) => s.selected);
  const tool = usePlay((s) => s.tool);
  const node = scene?.tree.find((n) => n.id === selected);
  const site = useSite(node, scene?.props);
  const ask = useAsk();
  const edits = useCan()("edit");
  const note = edits ? dragNote(node, site, scene?.props ?? null, tool) : undefined;
  if (!note) return null;
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-8 z-10 flex justify-center">
      <FloatBar className="pointer-events-auto static flex-wrap gap-1.5 pl-2.5">
        <span role="status" className="text-xs text-fg">
          {note.says}
        </span>
        <Button size="sm" variant="ghost" icon={Sparkles} onClick={() => ask(note.ask)}>
          Ask the agent to change that
        </Button>
      </FloatBar>
    </div>
  );
}

/**
 * Make editable: shown while nothing on a Scenario's screen comes from a content file (all of it is
 * made by game code), so Scene view can't open any of it on its own. Starts the Play agent on
 * turning it into content files (a screen, actors); the selected code-made object, if any, is what it starts from.
 */
function MakeEditable({ projectId, scenario }: { projectId: string; scenario: string }) {
  const tree = useSession("scene")?.tree;
  const selected = usePlay((s) => s.selected);
  const scenarios = useTopic<ScenariosState>(topics.part(projectId, "scenarios"));
  if (!tree || tree.length === 0 || tree.some((n) => "file" in n.source)) return null;
  const path = scenarios?.scenarios.find((s) => s.id === scenario)?.path;
  const node = tree.find((n) => n.id === selected);
  const site = node && "code" in node.source ? node.source.code : undefined;
  const traced = site && !site.startsWith("untraced") ? site : undefined;
  const make = () =>
    void runJob({
      section: "play",
      job: "create",
      title: `Make ${scenario} editable`,
      task: [
        `Scenario \`${scenario}\`${path ? ` (\`${path}\`)` : ""} shows only objects built by game code, so Scene view can't open them on their own.`,
        node
          ? `Make ${node.name}${traced ? ` (made at \`${traced}\`)` : ""} and what belongs with it editable as content files: a screen for a whole page, an actor for a piece that is placed or reused.`
          : "Make what this Scenario shows editable as content files: a screen for a whole page, an actor for a piece that is placed or reused.",
        `Have the code build them from those files, keep behaviour in code, and name \`${scenario}\` in each file's \`see\`.`,
      ].join(" "),
      ...(path ? { attachments: [path] } : {}),
    });
  return (
    <IconButton
      icon={Sparkles}
      label="Make editable: the agent turns what this Scenario shows into screens or actors you can open and edit here"
      className="text-iris-2 hover:text-iris-2"
      onClick={make}
    />
  );
}

/**
 * The canvas's floating bars (doc 28): tools, gizmo space, snap and grid top left; safe area,
 * layout bounds, lint markers and Frame selection top right. A Scenario's paused game has the
 * same tools as a scene, plus Open in Play, which plays it in the Game view.
 */
function FloatingTools({
  projectId,
  layout,
  scenario,
  onDevice,
  see,
}: {
  projectId: string;
  layout: boolean;
  /** The Scenario the game stands still on; empty at the game's own start. */
  scenario: string | undefined;
  /** The device's screen is part of the picture. */
  onDevice: boolean;
  /**
   * For a content file: the Scenarios that show it in the running game, the best first (none:
   * the game just plays).
   */
  see: string[] | undefined;
}) {
  const play = usePlay();
  const can = useCan();
  const edits = can("edit");
  const { unit, steps } = useUnit();
  const snap = useSnap();
  const showScenario = useShowScenario();
  const running = scenario !== undefined;
  // Without an editor in the picture only the hand is left, over a running game.
  const tools = edits ? TOOLS : running ? TOOLS.filter((t) => t.tool === "hand") : [];
  return (
    // Side by side, or one under the other where the picture is narrow.
    <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-start gap-2 [&>*]:pointer-events-auto">
      {edits || running || onDevice ? (
        <FloatBar className="static flex-wrap">
          {tools.map((t) => (
            <IconButton
              key={t.tool}
              icon={t.icon}
              label={t.label}
              shortcut={t.key}
              active={play.tool === t.tool}
              onClick={() => play.setTool(play.tool === t.tool ? "move" : t.tool)}
            />
          ))}
          {edits ? (
            <>
              <FloatDivider />
              <Button
                size="sm"
                variant="ghost"
                title="Gizmo axes (X)"
                onClick={() => play.setSpace(play.space === "world" ? "local" : "world")}
              >
                {play.space === "world" ? "World" : "Local"}
              </Button>
              <Select
                size="sm"
                label="Snap"
                value={String(snap)}
                onChange={(v) => play.setSnap(unit, Number(v))}
                options={[0, ...steps].map((v) => ({
                  value: String(v),
                  label: v === 0 ? "No snap" : `Snap ${v}`,
                }))}
              />
            </>
          ) : null}
          {edits || running ? (
            <IconButton
              icon={Grid3x3}
              label="Grid"
              active={play.overlays.grid}
              onClick={() => play.toggleOverlay("grid")}
            />
          ) : null}
          {onDevice ? (
            <>
              {edits || running ? <FloatDivider /> : null}
              <LandscapeButton />
            </>
          ) : null}
        </FloatBar>
      ) : null}
      {running || see || layout ? (
        <FloatBar className="static ml-auto">
          {running ? (
            <IconButton
              icon={Play}
              label={scenario ? "Play this Scenario" : "Play the game"}
              className="text-accent hover:text-accent"
              onClick={() => showScenario(scenario || null)}
            />
          ) : null}
          {scenario && can("content") ? (
            <MakeEditable projectId={projectId} scenario={scenario} />
          ) : null}
          {see ? (
            <>
              {see.length > 1 ? (
                <Menu
                  trigger={
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Play}
                      title="Plays the game up to a moment that shows this, with your edits in it"
                    >
                      See it in the game
                    </Button>
                  }
                  items={see.map((id) => ({ label: id, onSelect: () => showScenario(id) }))}
                />
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={Play}
                  title={
                    see[0]
                      ? `Plays the game up to "${see[0]}", with your edits in it`
                      : "Plays the game, with your edits in it (no Scenario shows this yet)"
                  }
                  onClick={() => showScenario(see[0] ?? null)}
                >
                  See it in the game
                </Button>
              )}
              {layout ? <FloatDivider /> : null}
            </>
          ) : null}
          {layout ? (
            <IconButton
              icon={Smartphone}
              label="Safe area"
              active={play.overlays.safe}
              onClick={() => play.toggleOverlay("safe")}
            />
          ) : null}
        </FloatBar>
      ) : null}
    </div>
  );
}
