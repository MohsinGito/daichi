import type { CurveChannel } from "@daichi/runtime/rig";
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { dragRef, spotRef } from "@/data/attach";
import {
  Button,
  ContextMenu,
  IconButton,
  type MenuItem,
  PanelHead,
  Segmented,
  Slider,
} from "@/kit";
import {
  ActivityIcon,
  ChevronRight,
  FeelIcon,
  MusicIcon,
  Plus,
  SparklesIcon,
  StarIcon,
  StepForward,
  ZapIcon,
} from "@/kit/icons";
import { cn } from "@/lib/utils";
import { useLive } from "../rig/RigStage";
import { CHANNEL_TONE, CurveGraph, type GraphChannel } from "./CurveGraph";
import { SpacingGlyph } from "./SpacingPicker";
import { useWave } from "./sounds";
import { type EffectKind, type PlainSpacing, SPACING_WORDS } from "./words";

export interface SheetPose {
  /** Index in the move's pose list. */
  index: number;
  /** Timed frame (after feel). */
  at: number;
  label: string;
  selected: boolean;
  /** Feel moved it: it can't be dragged. */
  locked: boolean;
  /** How the motion travels into it from the pose before. */
  spacing: PlainSpacing | "custom";
  /** A still of the pose, once drawn. */
  thumb?: string | undefined;
}

export interface SheetEffect {
  index: number;
  at: number;
  kind: EffectKind;
  label: string;
  selected: boolean;
  /** A sound beat's clip (its wave shows on the lane). */
  wave?: string | null | undefined;
}

/** One of a joint's own keys (it can be picked, slid, copied and eased). */
export interface SheetKey {
  id: string;
  frame: number;
  ch: CurveChannel;
  /** Holds until the next key. */
  hold: boolean;
}

export interface SheetRow {
  id: string;
  label: string;
  /** What its label drags into Ask Daichi as. */
  drag?: string | undefined;
  /** Whole frames where a pose or a layer moves it (they move with their pose). */
  fixed: number[];
  /** Its own keys. */
  keys: SheetKey[];
}

/** A row of layer keys: a piece's picture and colour keys, the draw order, or a follow's or
 * path's amount. */
export interface SheetLayerRow {
  id: string;
  label: string;
  /** The joint it hangs on: its line shows under that joint's row. */
  joint?: string | undefined;
  keys: {
    /** Its id among the picked keys. */
    id: string;
    kind: "look" | "color" | "order" | "follow" | "path" | "bend";
    at: number;
    frame: number;
    label: string;
  }[];
}

/** How a key drag moves keys: pushing later keys along, round a loop, or copies. */
export interface SlideMode {
  later?: boolean;
  wrap?: boolean;
  copy?: boolean;
}

/** What the curve view shows and does (the sheet lays it out beside the channel list). */
export interface SheetCurves {
  channels: GraphChannel[];
  hidden: ReadonlySet<string>;
  /** Shows or hides a channel; `solo` shows only it (or all again). */
  onToggle: (id: string, solo: boolean) => void;
  /** What the view says when there are no lines. */
  empty: string;
  onDragKeys: (ids: string[], frames: number, value: number, done: boolean) => void;
  onSlopes: (
    channel: GraphChannel,
    frame: number,
    slopes: { in?: number; out?: number },
    done: boolean,
  ) => void;
}

/** The channels' names, in the order their lines show under an opened joint. */
export const CHANNEL_WORDS: [CurveChannel, string][] = [
  ["rotate", "Turn"],
  ["x", "Move X"],
  ["y", "Move Y"],
  ["scaleX", "Size X"],
  ["scaleY", "Size Y"],
  ["shearX", "Shear X"],
  ["shearY", "Shear Y"],
];

export const EFFECT_ICON: Record<EffectKind, typeof ZapIcon> = {
  signal: StarIcon,
  moment: FeelIcon,
  sound: MusicIcon,
  fx: SparklesIcon,
  flash: ZapIcon,
  camera: ActivityIcon,
};

const LABEL = 184;
/** Clips what is drawn over the lanes (playhead, end, loop) at the names' column, which stays put
 * while the lanes scroll sideways. */
const LANE_ONLY = { clipPath: `inset(0 0 0 calc(var(--sx, 0px) + ${LABEL}px))` };
/** A pose card's width on the timeline. */
const CARD_W = 56;
const PAD = 16;
const STEPS = [1, 2, 4, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Hidden (a step kept loaded behind another) reads 0: keep the last width, so the rows
    // don't rebuild twice on the way back.
    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0) setW(el.clientWidth);
    });
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const pad2 = (f: number) => String(Math.round(f)).padStart(2, "0");

/** A beat's chip colour by what it does: sounds and moments in iris, hits on screen in warn. */
const EFFECT_TONE: Record<EffectKind, string> = {
  signal: "border-line-2 bg-surface-3 text-fg",
  moment: "border-iris/40 bg-iris/15 text-iris-2",
  sound: "border-iris/40 bg-iris/15 text-iris-2",
  fx: "border-warn/40 bg-warn/10 text-warn",
  flash: "border-warn/40 bg-warn/10 text-warn",
  camera: "border-warn/40 bg-warn/10 text-warn",
};

/**
 * The move's timeline (doc 19, Animate): a head (Keys | Curves, the toolbar, + Beat), a frame
 * ruler, the key poses as cards with their picture (the gap between two says how the motion
 * travels; click to change it), the beats, then one row per keyed joint, with a playhead. A
 * joint's own keys are solid and can be picked (click, Shift-click, or drag a box), slid, copied,
 * pasted and eased (right-click); the hollow marks are where its poses move it. A joint opens into
 * one line per channel. Zoom sits at the bottom left. The transport sits in the character's bar.
 */
export function Dopesheet({
  file,
  view,
  onView,
  curves,
  loop,
  onLoop,
  layers,
  onPickLayerKey,
  onPickLayer,
  pickedLayers,
  onDeleteKeys,
  onScaleKeys,
  fps,
  total,
  frame,
  liveFrame,
  playing,
  poses,
  rows,
  tools,
  showPoses = true,
  showBeats = true,
  selectedRow,
  onSelectRow,
  keySel,
  onSelectKeys,
  onMoveKeys,
  keyMenu,
  effects,
  onScrub,
  onSelectPose,
  onRetimePose,
  onSpacing,
  onAddPose,
  onStepPose,
  onSelectEffect,
  onMoveEffect,
  onAddEffect,
  onLength,
}: {
  /** The move's file (the Poses and Beats labels drag in as their lists in it). */
  file: string;
  /** Keys (the dopesheet) or Curves (the graph of the picked joints). */
  view: "keys" | "curves";
  onView: (view: "keys" | "curves") => void;
  curves: SheetCurves;
  /** The part of the move playback loops over, if one is set (screen only). */
  loop: { from: number; to: number } | null;
  onLoop: (range: { from: number; to: number } | null) => void;
  layers: SheetLayerRow[];
  /** A layer key clicked: its layer (or what it moves) is picked. */
  onPickLayerKey: (row: string, key: SheetLayerRow["keys"][number]) => void;
  /** A layer row's name clicked: its layer (or what it moves) is picked. */
  onPickLayer: (row: string) => void;
  /** The layer rows whose layer is picked. */
  pickedLayers: ReadonlySet<string>;
  onDeleteKeys: (ids: string[]) => void;
  /** Stretch (factor over 1) or squash the keys' timing about a frame; `done` on release. */
  onScaleKeys: (ids: string[], pivot: number, factor: number, done: boolean) => void;
  fps: number;
  /** Frames. */
  total: number;
  frame: number;
  /** The playhead while playing (fractional frames), read each animation frame. */
  liveFrame?: () => number;
  playing: boolean;
  /** In time order. */
  poses: SheetPose[];
  rows: SheetRow[];
  /** The toolbar, in the head between the view switch and + Beat. */
  tools?: React.ReactNode;
  /** The filter can hide the poses' and beats' rows. */
  showPoses?: boolean;
  showBeats?: boolean;
  selectedRow: string | null;
  onSelectRow: (id: string | null) => void;
  /** The picked keys' ids. */
  keySel: ReadonlySet<string>;
  onSelectKeys: (ids: string[], mode: "replace" | "add" | "toggle") => void;
  /** Slide keys `by` frames from where the drag began; `done` on release. */
  onMoveKeys: (ids: string[], by: number, done: boolean, mode: SlideMode) => void;
  /** What right-clicking the keys offers (acts on the picked ones). */
  keyMenu: (MenuItem | "separator")[];
  effects: SheetEffect[];
  onScrub: (frame: number) => void;
  onSelectPose: (index: number) => void;
  onRetimePose: (index: number, frame: number, done: boolean) => void;
  /** Cycles how the motion travels into this pose. */
  onSpacing: (index: number) => void;
  onAddPose: (frame: number) => void;
  /** Jump to the pose before or after the playhead. */
  onStepPose: (dir: 1 | -1) => void;
  onSelectEffect: (index: number) => void;
  onMoveEffect: (index: number, frame: number, done: boolean) => void;
  onAddEffect: (frame: number) => void;
  /** The end line dragged to a frame; `done` on release. */
  onLength: (frame: number, done: boolean) => void;
}) {
  const [scroller, view_] = useWidth<HTMLDivElement>();
  /** Zoom: a frame's width as a power of two, from a quarter pixel (thousands of frames) to 256. */
  const [zoom, setZoom] = useState(3);
  const per = 2 ** zoom;
  const end = Math.max(1, total);
  /** How far right the timeline has been scrolled, in frames: it grows as you go (as in Spine). */
  const [far, setFar] = useState(0);
  const fits = Math.max(0, (view_ - LABEL - PAD * 2) / per);
  /** Frames shown: the screen's worth, past the end and as far as scrolled; a key there moves the end. */
  const room = Math.ceil(Math.max(end + 10, fits, far));
  const lane = PAD * 2 + room * per;
  const x = (f: number) => PAD + f * per;
  const frameAt = (e: { clientX: number }, el: Element) => {
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(room, Math.round((e.clientX - r.left - PAD) / per)));
  };
  /** The end line is being dragged. */
  const endDrag = useRef(false);
  /** A ruler drag's pointer, while the timeline scrolls under it at the edges. */
  const edge = useRef<{ x: number; el: Element; run: boolean } | null>(null);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const flip = useCallback(
    (id: string) =>
      setOpen((o) => {
        const next = new Set(o);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );
  const keysBox = useRef<HTMLDivElement>(null);
  /** Layer rows under their joint's row; the rest (the draw order) stand alone. */
  const { under, loose } = useMemo(() => {
    const ids = new Set(rows.map((r) => r.id));
    const under = new Map<string, SheetLayerRow[]>();
    const loose: SheetLayerRow[] = [];
    for (const l of layers)
      if (l.joint && ids.has(l.joint)) under.set(l.joint, [...(under.get(l.joint) ?? []), l]);
      else loose.push(l);
    return { under, loose };
  }, [rows, layers]);
  // The pose at each whole frame, kept while the poses stay (the rows skip re-rendering on scrub).
  const posesKey = poses.map((p) => `${Math.round(p.at)}:${p.index}`).join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuilt when the poses' frames change
  const poseAt = useMemo(
    () => new Map(poses.map((p) => [Math.round(p.at), p.index] as const)),
    [posesKey],
  );
  /** A drag on the keys: sliding picked keys, or a box picking them. */
  const keyDrag = useRef<
    | { kind: "slide"; x: number; ids: string[]; by: number; mode: SlideMode; pick: () => void }
    | {
        kind: "retime";
        index: number;
        x: number;
        moved: boolean;
        /** The first pose, or one Feel times: it stays put. */
        fixed: boolean;
        lane: Element;
        pick: () => void;
      }
    | { kind: "box"; x: number; y: number; add: boolean; moved: boolean; frame: number }
    | null
  >(null);
  const [band, setBand] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  // Stable handlers, so the joint rows (the bulk of a big move) skip re-rendering on scrub.
  const latest = useRef({ onScrub, onSelectRow, onPickLayer });
  latest.current = { onScrub, onSelectRow, onPickLayer };
  const pickLayer = useCallback((row: string) => latest.current.onPickLayer(row), []);
  const scrub = useCallback((f: number) => latest.current.onScrub(f), []);
  const selectRow = useCallback((id: string | null) => latest.current.onSelectRow(id), []);
  // Every other frame labelled; each frame only when zoomed in a long way.
  const step = per >= 56 ? 1 : (STEPS.find((s) => s > 1 && s * per >= 28) ?? 10000);
  const ticks: number[] = [];
  for (let f = 0; f <= room; f += step) ticks.push(f);
  const rowCls = "flex border-b border-line/70";
  const labelCls =
    "sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-line bg-bg px-3";
  /** A loop range being drawn or an end of it being dragged. */
  const loopDrag = useRef<{ end: "new" | "from" | "to"; start: number } | null>(null);
  const setLoopAt = (f: number) => {
    const d = loopDrag.current;
    if (!d) return;
    if (d.end === "new") onLoop({ from: Math.min(d.start, f), to: Math.max(d.start, f) });
    else if (loop) {
      const next = d.end === "from" ? { from: f, to: loop.to } : { from: loop.from, to: f };
      onLoop({ from: Math.min(next.from, next.to), to: Math.max(next.from, next.to) });
    }
  };
  // The picked keys' frames and rows, for the box whose edges stretch their timing.
  const scaleBox = (() => {
    if (view !== "keys" || keySel.size < 2) return null;
    let top = Number.POSITIVE_INFINITY;
    let bottom = -1;
    let first = Number.POSITIVE_INFINITY;
    let last = -1;
    let y = 0;
    const mark = (keys: SheetKey[]) => {
      const on = keys.filter((k) => keySel.has(k.id));
      if (!on.length) return false;
      for (const k of on) {
        first = Math.min(first, k.frame);
        last = Math.max(last, k.frame);
      }
      return true;
    };
    for (const r of rows) {
      if (mark(r.keys)) {
        top = Math.min(top, y);
        bottom = y + ROW_H;
      }
      y += ROW_H;
      const chans = CHANNEL_WORDS.filter(([ch]) => r.keys.some((k) => k.ch === ch));
      const lines = under.get(r.id)?.length ?? 0;
      if (open.has(r.id) && (chans.length || lines)) {
        for (const [ch] of chans) {
          if (mark(r.keys.filter((k) => k.ch === ch))) {
            top = Math.min(top, y);
            bottom = y + ROW_H;
          }
          y += ROW_H;
        }
        y += lines * ROW_H;
      }
    }
    return last > first ? { top, bottom, first, last } : null;
  })();
  const scaling = useRef<{ pivot: number; edge: number; ids: string[] } | null>(null);

  return (
    <section className="flex h-full min-h-0 flex-col">
      <PanelHead
        title={
          <Segmented
            size="sm"
            label="Timeline view"
            value={view}
            onChange={onView}
            options={[
              { value: "keys", label: "Keys", hint: "The poses and every key, row by row" },
              { value: "curves", label: "Curves", hint: "The picked joints' changes as lines" },
            ]}
          />
        }
        actions={
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => onAddEffect(frame)}>
            Beat
          </Button>
        }
      >
        {tools}
      </PanelHead>

      <div
        ref={scroller}
        className="relative min-h-0 flex-1 overflow-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          // Where the names' column sits now, for the lines drawn over the lanes (`LANE_ONLY`).
          el.style.setProperty("--sx", `${el.scrollLeft}px`);
          if (el.scrollLeft + el.clientWidth > el.scrollWidth - 100) setFar(room + fits);
        }}
      >
        <div className="relative flex min-h-full flex-col" style={{ width: LABEL + lane }}>
          {/* Ruler */}
          <div className={cn(rowCls, "sticky top-0 z-20 h-6 bg-bg")}>
            <div className={cn(labelCls, "text-2xs text-faint")} style={{ width: LABEL }}>
              {view === "keys" ? "Joint" : "Channel"}
            </div>
            <div
              className="relative cursor-ew-resize"
              style={{ width: lane }}
              title="Drag to scrub · Shift-drag to loop just a part"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                const f = frameAt(e, e.currentTarget);
                if ((e.target as HTMLElement).dataset.moveEnd) {
                  endDrag.current = true;
                  return;
                }
                const end = (e.target as HTMLElement).dataset.loopEnd as "from" | "to" | undefined;
                if (end || e.shiftKey) {
                  loopDrag.current = { end: end ?? "new", start: f };
                  if (!end) onLoop({ from: f, to: f });
                  return;
                }
                onScrub(f);
              }}
              onPointerMove={(e) => {
                if (e.buttons !== 1) return;
                const at = (clientX: number, el: Element) => {
                  const f = frameAt({ clientX }, el);
                  if (endDrag.current) onLength(Math.max(1, f), false);
                  else if (loopDrag.current) setLoopAt(f);
                  else onScrub(f);
                };
                at(e.clientX, e.currentTarget);
                // Held near an edge, the timeline scrolls on (and grows on the right) under it.
                const was = edge.current;
                edge.current = { x: e.clientX, el: e.currentTarget, run: was?.run ?? false };
                if (was?.run) return;
                edge.current.run = true;
                const tick = () => {
                  const d = edge.current;
                  const sc = scroller.current;
                  if (!d || !sc) return;
                  const r = sc.getBoundingClientRect();
                  const over = d.x - (r.right - 32);
                  const under = r.left + LABEL + 32 - d.x;
                  const by =
                    over > 0
                      ? Math.min(40, 4 + over / 2)
                      : under > 0
                        ? -Math.min(40, 4 + under / 2)
                        : 0;
                  if (by && (by > 0 || sc.scrollLeft > 0)) {
                    sc.scrollLeft += by;
                    at(Math.max(r.left + LABEL, Math.min(r.right, d.x)), d.el);
                  }
                  requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
              }}
              onLostPointerCapture={() => {
                edge.current = null;
              }}
              onPointerUp={(e) => {
                edge.current = null;
                if (endDrag.current) {
                  endDrag.current = false;
                  onLength(Math.max(1, frameAt(e, e.currentTarget)), true);
                  return;
                }
                const d = loopDrag.current;
                loopDrag.current = null;
                // A Shift-click with no drag clears it.
                if (d?.end === "new" && loop && loop.to - loop.from < 1) onLoop(null);
              }}
            >
              {loop ? (
                // biome-ignore lint/a11y/noStaticElementInteractions: double-click the loop range to clear it
                <div
                  className="absolute inset-y-0 bg-accent/20"
                  style={{ left: x(loop.from), width: Math.max(1, x(loop.to) - x(loop.from)) }}
                  title={`Loops frames ${loop.from}–${loop.to} · drag its ends · double-click to clear`}
                  onDoubleClick={() => onLoop(null)}
                >
                  <span
                    data-loop-end="from"
                    className="absolute inset-y-0 -left-1 w-2 cursor-col-resize rounded-l-[2px] bg-accent"
                  />
                  <span
                    data-loop-end="to"
                    className="absolute inset-y-0 -right-1 w-2 cursor-col-resize rounded-r-[2px] bg-accent"
                  />
                </div>
              ) : null}
              <span
                data-move-end="1"
                title="The move ends here · drag to change"
                className="absolute inset-y-0 z-[1] w-2 -translate-x-1/2 cursor-col-resize after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-muted"
                style={{ left: x(end) }}
              />
              {ticks.map((t) => (
                <span
                  key={t}
                  className="pointer-events-none absolute top-0 flex h-full -translate-x-1/2 flex-col items-center"
                  style={{ left: x(t) }}
                >
                  <span className="pt-0.5 font-mono text-2xs text-faint">{pad2(t)}</span>
                  <span className="mt-auto h-1.5 w-px bg-line-2" />
                </span>
              ))}
            </div>
          </div>

          {view === "curves" ? (
            <div className="flex min-h-0 flex-1">
              <div
                className="sticky left-0 z-10 flex shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-line bg-bg px-1.5 py-1.5"
                style={{ width: LABEL }}
              >
                {curves.channels.map((c) => {
                  const off = curves.hidden.has(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={!off}
                      title="Click to show or hide · Alt-click to show only this"
                      onClick={(e) => curves.onToggle(c.id, e.altKey)}
                      className="flex h-6 shrink-0 items-center gap-2 rounded-[var(--radius-control)] px-1.5 text-left text-xs hover:bg-surface-2"
                    >
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full bg-current",
                          CHANNEL_TONE[c.ch],
                          off && "opacity-25",
                        )}
                      />
                      <span className={cn("truncate", off ? "text-faint" : "text-fg")}>
                        {c.label}
                      </span>
                    </button>
                  );
                })}
                {curves.channels.length === 0 ? (
                  <p className="px-1.5 py-1 text-2xs text-faint">{curves.empty}</p>
                ) : null}
              </div>
              <div className="relative min-h-[120px] flex-1">
                <CurveGraph
                  channels={curves.channels}
                  hidden={curves.hidden}
                  lane={lane}
                  per={per}
                  pad={PAD}
                  poses={poses.map((p) => p.at)}
                  keySel={keySel}
                  keyMenu={keyMenu}
                  onSelectKeys={onSelectKeys}
                  onDragKeys={curves.onDragKeys}
                  onSlopes={curves.onSlopes}
                  onDeleteKeys={onDeleteKeys}
                  onScrub={onScrub}
                />
              </div>
            </div>
          ) : (
            <>
              {/* Poses, beats, joints and layers: one box picks keys across them */}
              <ContextMenu items={keyMenu}>
                {/* biome-ignore lint/a11y/noStaticElementInteractions: keys are picked, slid and double-clicked away */}
                <div
                  ref={keysBox}
                  className="relative flex-1"
                  onPointerDown={(e) => {
                    const el = e.target as HTMLElement;
                    const keyEl = el.closest<HTMLElement>("[data-keys]");
                    // Buttons (a gap's spacing) and the names on the left keep their own click.
                    if (!keyEl && el.closest("button")) return;
                    const left = scroller.current?.getBoundingClientRect().left ?? 0;
                    if (e.clientX < left + LABEL) return;
                    // A box can start anywhere among the rows, or in the space under them.
                    const laneEl =
                      el.closest<HTMLElement>("[data-lane]") ??
                      keysBox.current?.querySelector<HTMLElement>("[data-lane]");
                    if (!laneEl) return;
                    const frameHere = frameAt(e, laneEl);
                    const row = laneEl.dataset.lane ?? "";
                    if (keyEl) {
                      const ids = JSON.parse(keyEl.dataset.keys ?? "[]") as string[];
                      const all = ids.every((id) => keySel.has(id));
                      if (e.button === 2) {
                        if (!all) onSelectKeys(ids, "replace");
                        return;
                      }
                      if (e.button !== 0) return;
                      const mod = e.metaKey || e.ctrlKey;
                      // Alt: later keys come along; Mod+Alt: round the loop; Mod+Shift: copies.
                      const mode: SlideMode = e.altKey
                        ? mod
                          ? { wrap: true }
                          : { later: true }
                        : mod && e.shiftKey
                          ? { copy: true }
                          : {};
                      if (!e.altKey && !(mod && e.shiftKey) && (e.shiftKey || mod)) {
                        onSelectKeys(ids, "toggle");
                        return;
                      }
                      if (!all) onSelectKeys(ids, "replace");
                      laneEl.setPointerCapture(e.pointerId);
                      const going = all ? [...keySel] : ids;
                      const at = Number(keyEl.dataset.frame ?? frameHere);
                      const layerRow = keyEl.dataset.layer;
                      const cardPose = keyEl.dataset.pose;
                      // A click (no drag) opens what was clicked.
                      const pick =
                        cardPose !== undefined
                          ? () => onSelectPose(Number(cardPose))
                          : layerRow !== undefined
                            ? () => {
                                const k = layers
                                  .find((r) => r.id === layerRow)
                                  ?.keys.find((x) => x.id === ids[0]);
                                if (k) onPickLayerKey(layerRow, k);
                              }
                            : () => {
                                scrub(at);
                                selectRow(row);
                              };
                      // One pose dragged alone retimes it: the keys around it stretch along.
                      const one = going.length === 1 ? going[0] : undefined;
                      if (one?.startsWith("pose:") && !e.altKey && !mod) {
                        const index = Number(one.slice(5));
                        const sp = poses.find((p) => p.index === index);
                        keyDrag.current = {
                          kind: "retime",
                          index,
                          x: e.clientX,
                          moved: false,
                          fixed: !sp || sp.locked || poses[0]?.index === index,
                          lane: laneEl,
                          pick,
                        };
                        return;
                      }
                      keyDrag.current = {
                        kind: "slide",
                        x: e.clientX,
                        ids: going,
                        by: 0,
                        mode,
                        pick,
                      };
                      return;
                    }
                    if (e.button !== 0) return;
                    const fixed = el.closest<HTMLElement>("[data-fixed]");
                    if (fixed) {
                      scrub(Number(fixed.dataset.fixed));
                      selectRow(row);
                      return;
                    }
                    const box = keysBox.current?.getBoundingClientRect();
                    if (!box) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    keyDrag.current = {
                      kind: "box",
                      x: e.clientX - box.left,
                      y: e.clientY - box.top,
                      add: e.shiftKey || e.metaKey || e.ctrlKey,
                      moved: false,
                      frame: frameHere,
                    };
                  }}
                  onPointerMove={(e) => {
                    const d = keyDrag.current;
                    if (!d || e.buttons !== 1) return;
                    if (d.kind === "retime") {
                      if (d.fixed || (!d.moved && Math.abs(e.clientX - d.x) < 4)) return;
                      d.moved = true;
                      onRetimePose(d.index, Math.max(1, frameAt(e, d.lane)), false);
                      return;
                    }
                    if (d.kind === "slide") {
                      const by = Math.round((e.clientX - d.x) / per);
                      if (by === d.by) return;
                      d.by = by;
                      onMoveKeys(d.ids, by, false, d.mode);
                      return;
                    }
                    const box = keysBox.current?.getBoundingClientRect();
                    if (!box) return;
                    const x = e.clientX - box.left;
                    const y = e.clientY - box.top;
                    if (!d.moved && Math.hypot(x - d.x, y - d.y) < 4) return;
                    d.moved = true;
                    const r = {
                      x: Math.min(x, d.x),
                      y: Math.min(y, d.y),
                      w: Math.abs(x - d.x),
                      h: Math.abs(y - d.y),
                    };
                    setBand(r);
                    const hit: string[] = [];
                    for (const k of keysBox.current?.querySelectorAll<HTMLElement>("[data-keys]") ??
                      []) {
                      const b = k.getBoundingClientRect();
                      const cx = b.left + b.width / 2 - box.left;
                      const cy = b.top + b.height / 2 - box.top;
                      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h)
                        hit.push(...(JSON.parse(k.dataset.keys ?? "[]") as string[]));
                    }
                    onSelectKeys(hit, d.add ? "add" : "replace");
                  }}
                  onPointerUp={(e) => {
                    const d = keyDrag.current;
                    keyDrag.current = null;
                    setBand(null);
                    if (!d) return;
                    if (d.kind === "retime") {
                      if (d.moved) onRetimePose(d.index, Math.max(1, frameAt(e, d.lane)), true);
                      else d.pick();
                    } else if (d.kind === "slide") {
                      if (d.by !== 0) onMoveKeys(d.ids, d.by, true, d.mode);
                      else d.pick();
                    } else if (!d.moved) {
                      if (!d.add) onSelectKeys([], "replace");
                      scrub(d.frame);
                    }
                  }}
                  onDoubleClick={(e) => {
                    // Double-click takes a key away (a pose only goes with Delete).
                    const keyEl = (e.target as HTMLElement).closest<HTMLElement>("[data-keys]");
                    const ids = (JSON.parse(keyEl?.dataset.keys ?? "[]") as string[]).filter(
                      (id) => !id.startsWith("pose:"),
                    );
                    if (ids.length) onDeleteKeys(ids);
                  }}
                >
                  {/* Poses */}
                  <div className={cn(rowCls, "h-[72px] bg-surface-2/50", !showPoses && "hidden")}>
                    <div
                      className={cn(labelCls, "flex-col items-start justify-center gap-0.5")}
                      style={{ width: LABEL }}
                    >
                      <span
                        className="flex w-full items-center gap-2"
                        {...dragRef(spotRef(file, "/poses"), "Poses")}
                      >
                        <span className="size-2 rotate-45 rounded-[1px] border border-accent" />
                        <span className="text-sm font-semibold text-fg">Poses</span>
                        <span className="ml-auto font-mono text-2xs text-faint">
                          {poses.length}
                        </span>
                      </span>
                      <span className="flex items-center gap-0.5">
                        <IconButton
                          size="sm"
                          icon={StepForward}
                          className="-scale-x-100"
                          label="Previous pose"
                          onClick={() => onStepPose(-1)}
                        />
                        <IconButton
                          size="sm"
                          icon={StepForward}
                          label="Next pose"
                          onClick={() => onStepPose(1)}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Plus}
                          className="ml-1"
                          onClick={() => onAddPose(frame)}
                        >
                          Add pose
                        </Button>
                      </span>
                    </div>
                    {/* biome-ignore lint/a11y/noStaticElementInteractions: double-click the lane to add a pose */}
                    <div
                      data-lane="poses"
                      className="relative"
                      style={{ width: lane }}
                      title="Double-click to add a pose"
                      onDoubleClick={(e) => {
                        if (e.target === e.currentTarget) onAddPose(frameAt(e, e.currentTarget));
                      }}
                    >
                      {poses.map((p, k) => {
                        const prev = poses[k - 1];
                        if (!prev) return null;
                        const room = x(p.at) - x(prev.at) - CARD_W;
                        const word =
                          SPACING_WORDS.find((w) => w.value === p.spacing)?.label ?? "Custom";
                        return (
                          <span key={`gap-${p.index}`}>
                            <span
                              className="pointer-events-none absolute top-1/2 h-px bg-line-2"
                              style={{ left: x(prev.at) + CARD_W / 2, width: Math.max(0, room) }}
                            />
                            {room > 76 ? (
                              <button
                                type="button"
                                title={`Travels into ${p.label}: ${word}. Click to change`}
                                onClick={() => onSpacing(p.index)}
                                className="absolute top-1/2 z-[1] flex h-5 -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-line-2 bg-surface px-1.5 text-2xs text-muted hover:border-muted hover:text-fg"
                                style={{ left: (x(prev.at) + x(p.at)) / 2 }}
                              >
                                <SpacingGlyph spacing={p.spacing} className="size-3" />
                                {word}
                              </button>
                            ) : null}
                          </span>
                        );
                      })}
                      {poses.map((p, k) => {
                        const first = k === 0;
                        const last = p.at >= end - 0.5 && !first;
                        return (
                          <button
                            key={p.index}
                            type="button"
                            data-keys={JSON.stringify([`pose:${p.index}`])}
                            data-frame={p.at}
                            data-pose={p.index}
                            title={`${p.label} · frame ${pad2(p.at)}${p.locked ? " (Feel sets its time)" : ""}`}
                            className={cn(
                              "absolute top-1.5 z-[2] flex flex-col overflow-hidden rounded-[var(--radius-control)] border select-none",
                              first ? "" : last ? "-translate-x-full" : "-translate-x-1/2",
                              p.selected
                                ? "border-accent bg-selected-2 text-fg"
                                : "border-line-2 bg-surface-2 text-muted hover:border-muted hover:text-fg",
                              p.locked || first ? "cursor-pointer" : "cursor-grab",
                            )}
                            style={{
                              left: x(p.at) + (first ? -6 : last ? 6 : 0),
                              width: CARD_W,
                              height: 58,
                            }}
                          >
                            {p.thumb ? (
                              <img
                                src={p.thumb}
                                alt=""
                                draggable={false}
                                className="pointer-events-none h-10 w-full object-contain"
                              />
                            ) : (
                              <span className="h-10 w-full bg-bg-2" />
                            )}
                            <span className="w-full truncate px-1 text-center text-2xs leading-4">
                              {p.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Beats */}
                  <div className={cn(rowCls, "h-7", !showBeats && "hidden")}>
                    <div
                      className={labelCls}
                      style={{ width: LABEL }}
                      {...dragRef(spotRef(file, "/beats"), "Beats")}
                    >
                      <ZapIcon className="size-3.5 text-iris" aria-hidden />
                      <span className="text-xs font-semibold text-fg">Beats</span>
                      <span className="ml-auto font-mono text-2xs text-faint">
                        {effects.length}
                      </span>
                    </div>
                    {/* biome-ignore lint/a11y/noStaticElementInteractions: double-click the lane to add a beat */}
                    <div
                      className="relative"
                      style={{ width: lane }}
                      title="Double-click to add a beat"
                      onDoubleClick={(e) => {
                        if (e.target === e.currentTarget) onAddEffect(frameAt(e, e.currentTarget));
                      }}
                    >
                      {effects.map((b) =>
                        b.wave ? (
                          <BeatWave
                            key={`wave:${b.index}`}
                            url={b.wave}
                            left={x(b.at)}
                            perSecond={per * fps}
                            selected={b.selected}
                          />
                        ) : null,
                      )}
                      {effects.map((b, k) => {
                        const Icon = EFFECT_ICON[b.kind];
                        const near = effects.some(
                          (o, j) => j !== k && Math.abs(x(o.at) - x(b.at)) < 84,
                        );
                        const nth = effects.filter(
                          (o, j) => j < k && Math.abs(x(o.at) - x(b.at)) < 20,
                        ).length;
                        return (
                          <div
                            key={b.index}
                            title={`${b.label} · frame ${pad2(b.at)}`}
                            className={cn(
                              "absolute top-1/2 flex h-5 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center gap-1 rounded-[var(--radius-small)] border px-1.5 text-2xs whitespace-nowrap select-none",
                              b.selected
                                ? "border-accent bg-selected-2 text-fg"
                                : EFFECT_TONE[b.kind],
                            )}
                            style={{ left: x(b.at) + nth * 26 }}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              e.stopPropagation();
                              (e.currentTarget as Element).setPointerCapture(e.pointerId);
                              drag.current = { x: e.clientX, moved: false };
                            }}
                            onPointerMove={(e) => {
                              const d = drag.current;
                              if (!d || e.buttons !== 1) return;
                              if (!d.moved && Math.abs(e.clientX - d.x) < 4) return;
                              d.moved = true;
                              const laneEl = e.currentTarget.parentElement;
                              if (laneEl) onMoveEffect(b.index, frameAt(e, laneEl), false);
                            }}
                            onPointerUp={(e) => {
                              const d = drag.current;
                              drag.current = null;
                              const laneEl = e.currentTarget.parentElement;
                              if (d?.moved && laneEl)
                                onMoveEffect(b.index, frameAt(e, laneEl), true);
                              else onSelectEffect(b.index);
                            }}
                          >
                            <Icon className="size-3" aria-hidden />
                            {b.selected || !near ? b.label : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Joints */}
                  <div className="relative">
                    <JointRows
                      rows={rows}
                      poseAt={poseAt}
                      lane={lane}
                      per={per}
                      selected={selectedRow}
                      onSelect={selectRow}
                      keySel={keySel}
                      open={open}
                      onOpen={flip}
                      lines={under}
                      pickedLayers={pickedLayers}
                      onPickLayer={pickLayer}
                    />
                    {scaleBox && !band && !playing ? (
                      <div
                        className="pointer-events-none absolute z-20 rounded-[3px] border border-dashed border-accent/60"
                        style={{
                          left: LABEL + x(scaleBox.first) - 7,
                          width: x(scaleBox.last) - x(scaleBox.first) + 14,
                          top: scaleBox.top + 1,
                          height: scaleBox.bottom - scaleBox.top - 2,
                        }}
                      >
                        {(["first", "last"] as const).map((edge) => (
                          <span
                            key={edge}
                            title="Drag to stretch or squash the picked keys' timing"
                            className={cn(
                              "pointer-events-auto absolute inset-y-0 w-2 cursor-ew-resize rounded-[2px] bg-accent/50 hover:bg-accent",
                              edge === "first" ? "-left-1" : "-right-1",
                            )}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              e.stopPropagation();
                              e.currentTarget.setPointerCapture(e.pointerId);
                              scaling.current = {
                                pivot: edge === "first" ? scaleBox.last : scaleBox.first,
                                edge: edge === "first" ? scaleBox.first : scaleBox.last,
                                ids: [...keySel],
                              };
                            }}
                            onPointerMove={(e) => {
                              const d = scaling.current;
                              const lane = keysBox.current?.querySelector("[data-lane]");
                              if (!d || e.buttons !== 1 || !lane) return;
                              const f = frameAt(e, lane);
                              onScaleKeys(
                                d.ids,
                                d.pivot,
                                Math.max(0, (f - d.pivot) / (d.edge - d.pivot)),
                                false,
                              );
                            }}
                            onPointerUp={(e) => {
                              const d = scaling.current;
                              scaling.current = null;
                              const lane = keysBox.current?.querySelector("[data-lane]");
                              if (!d || !lane) return;
                              const f = frameAt(e, lane);
                              onScaleKeys(
                                d.ids,
                                d.pivot,
                                Math.max(0, (f - d.pivot) / (d.edge - d.pivot)),
                                true,
                              );
                            }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                  {loose.map((r) => (
                    <LayerLine
                      key={`layer:${r.id}`}
                      row={r}
                      lane={lane}
                      per={per}
                      keySel={keySel}
                      on={pickedLayers.has(r.id)}
                      onPick={pickLayer}
                    />
                  ))}
                  {rows.length === 0 && layers.length === 0 ? (
                    <div className={cn(rowCls, "h-14")}>
                      <div className={labelCls} style={{ width: LABEL }} />
                      <p className="self-center px-4 text-xs text-faint">
                        No joints keyed here yet. Pick a pose and drag a dot on the character.
                      </p>
                    </div>
                  ) : null}
                  {band ? (
                    <div
                      className="pointer-events-none absolute z-20 rounded-[2px] border border-accent/70 bg-accent/10"
                      style={{ left: band.x, top: band.y, width: band.w, height: band.h }}
                    />
                  ) : null}
                </div>
              </ContextMenu>
            </>
          )}

          <div className="pointer-events-none absolute inset-0 z-[15]" style={LANE_ONLY}>
            {/* Past the end: room to key in. */}
            <div
              className="absolute top-6 right-0 bottom-0 border-l border-muted bg-bg/45"
              style={{ left: LABEL + x(end) }}
            />
            {loop ? (
              <>
                <div
                  className="absolute top-6 bottom-0 bg-bg/45"
                  style={{ left: LABEL, width: x(loop.from) }}
                />
                <div
                  className="absolute top-6 right-0 bottom-0 bg-bg/45"
                  style={{ left: LABEL + x(loop.to) }}
                />
              </>
            ) : null}
          </div>
          <div className="pointer-events-none absolute inset-0 z-30" style={LANE_ONLY}>
            <Playhead read={liveFrame} on={playing} frame={frame} x={x} />
          </div>
          {/* Zoom, at the bottom of the names (it stays there while the rows scroll). */}
          <div
            className="sticky bottom-0 left-0 z-30 mt-auto flex h-7 shrink-0 items-center gap-2 border-t border-r border-line bg-bg px-3"
            style={{ width: LABEL }}
          >
            <Slider
              label="Timeline zoom"
              className="flex-1"
              value={zoom}
              min={-2}
              max={8}
              step={0.25}
              onChange={setZoom}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/** A sound beat's wave on the beats lane, from its frame for as long as the sound lasts. */
function BeatWave({
  url,
  left,
  perSecond,
  selected,
}: {
  url: string;
  left: number;
  /** Lane pixels per second. */
  perSecond: number;
  selected: boolean;
}) {
  const wave = useWave(url);
  if (!wave) return null;
  const width = Math.max(2, wave.seconds * perSecond);
  const n = wave.peaks.length;
  const h = 11;
  let d = "";
  for (let i = 0; i < n; i++) {
    const px = (i / n) * width;
    const amp = Math.max(0.5, (wave.peaks[i] ?? 0) * h);
    d += `M${px.toFixed(1)} ${(h - amp).toFixed(1)}V${(h + amp).toFixed(1)}`;
  }
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute top-[3px] overflow-visible"
      style={{ left, width, height: h * 2 }}
    >
      <path
        d={d}
        className={selected ? "stroke-accent/60" : "stroke-iris/35"}
        strokeWidth={Math.max(1, width / n - 0.3)}
      />
    </svg>
  );
}

/** A joint row's height (`h-6`). */
const ROW_H = 24;
const ROW =
  "flex h-6 border-b border-line/70 [contain-intrinsic-size:auto_24px] [content-visibility:auto]";
const ROW_LABEL =
  "sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-line px-3 text-left";

/**
 * One row per keyed joint, and a line per channel under an opened one. Memoised and independent
 * of the playhead, so playing and scrubbing don't touch it; rows scrolled out of view aren't laid
 * out or painted (`content-visibility`). Pointer work is the sheet's (keys carry their ids).
 */
const JointRows = memo(function JointRows({
  rows,
  poseAt,
  lane,
  per,
  selected,
  onSelect,
  keySel,
  open,
  onOpen,
  lines,
  pickedLayers,
  onPickLayer,
}: {
  rows: SheetRow[];
  /** The pose at each whole frame on screen. */
  poseAt: ReadonlyMap<number, number>;
  lane: number;
  per: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  keySel: ReadonlySet<string>;
  open: ReadonlySet<string>;
  onOpen: (id: string) => void;
  /** Each joint's layer rows (its pictures, colours, bends, follows), shown under it. */
  lines: ReadonlyMap<string, SheetLayerRow[]>;
  pickedLayers: ReadonlySet<string>;
  onPickLayer: (row: string) => void;
}) {
  const keyMark = (
    keys: { id: string; hold: boolean }[],
    frame: number,
    on: boolean,
    label: string,
  ) => {
    const picked = keys.some((k) => keySel.has(k.id));
    const hold = keys.every((k) => k.hold);
    return (
      <span
        key={frame}
        data-keys={JSON.stringify(keys.map((k) => k.id))}
        data-frame={frame}
        title={`${label} · frame ${pad2(frame)}${hold ? " · holds" : ""}`}
        className={cn(
          "absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 cursor-pointer",
          hold ? "rounded-[1px]" : "rotate-45 rounded-[1.5px]",
          picked
            ? "bg-accent ring-2 ring-accent/30"
            : on
              ? "bg-fg hover:bg-accent-2"
              : "bg-muted hover:bg-fg",
        )}
        style={{ left: PAD + frame * per }}
      />
    );
  };
  return (
    <>
      {rows.map((r) => {
        const on = selected === r.id;
        const mine = lines.get(r.id) ?? [];
        // The joint's row shows all its keys, its layers' too, so a closed row hides none.
        const byFrame = new Map<number, { id: string; hold: boolean }[]>();
        const put = (frame: number, k: { id: string; hold: boolean }) =>
          byFrame.set(frame, [...(byFrame.get(frame) ?? []), k]);
        for (const k of r.keys) put(k.frame, k);
        for (const l of mine)
          for (const k of l.keys) put(k.frame, { id: k.id, hold: k.kind === "look" });
        const chans = CHANNEL_WORDS.filter(([ch]) => r.keys.some((k) => k.ch === ch));
        const opens = chans.length > 0 || mine.length > 0;
        const opened = open.has(r.id) && opens;
        return (
          <Fragment key={r.id}>
            <div className={cn(ROW, on && "bg-selected")}>
              <div
                className={cn(
                  ROW_LABEL,
                  "pl-1",
                  on ? "bg-[color-mix(in_srgb,var(--accent)_10%,var(--bg))]" : "bg-bg",
                )}
                style={{ width: LABEL }}
              >
                {opens ? (
                  <button
                    type="button"
                    aria-label={opened ? `Close ${r.label}` : `Open ${r.label}'s keys`}
                    aria-expanded={opened}
                    onClick={() => onOpen(r.id)}
                    className="grid size-4 shrink-0 place-items-center rounded-[var(--radius-small)] text-faint hover:text-fg"
                  >
                    <ChevronRight className={cn("size-3", opened && "rotate-90")} />
                  </button>
                ) : (
                  <span className="size-4 shrink-0" />
                )}
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onSelect(on ? null : r.id)}
                  {...(r.drag ? dragRef(r.drag, r.label) : {})}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-xs",
                      on ? "text-accent" : "text-fg",
                    )}
                  >
                    {r.label}
                  </span>
                  <span className="truncate font-mono text-2xs text-faint">{r.id}</span>
                </button>
              </div>
              <div data-lane={r.id} className="relative" style={{ width: lane }}>
                {r.fixed.map((f) => {
                  // A pose there: the mark picks (and slides) that pose, the whole body.
                  const pose = poseAt.get(f);
                  const id = pose === undefined ? undefined : `pose:${pose}`;
                  return (
                    <span
                      key={`f${f}`}
                      {...(id ? { "data-keys": JSON.stringify([id]), "data-frame": f } : {})}
                      data-fixed={f}
                      title={`${r.label} · moved by a pose at frame ${pad2(f)}`}
                      className={cn(
                        "absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-pointer rounded-[1.5px] border",
                        id && keySel.has(id)
                          ? "border-accent bg-accent/40"
                          : on
                            ? "border-accent/70"
                            : "border-faint hover:border-fg",
                      )}
                      style={{ left: PAD + f * per }}
                    />
                  );
                })}
                {[...byFrame].map(([f, keys]) => keyMark(keys, f, on, r.label))}
              </div>
            </div>
            {opened
              ? chans.map(([ch, word]) => (
                  <div
                    key={`${r.id}|${ch}`}
                    className={cn(ROW, on ? "bg-selected" : "bg-surface-2/40")}
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(r.id)}
                      className={cn(
                        ROW_LABEL,
                        "pl-9 text-2xs",
                        on
                          ? "bg-[color-mix(in_srgb,var(--accent)_10%,var(--bg))] text-fg"
                          : "bg-bg text-muted hover:text-fg",
                      )}
                      style={{ width: LABEL }}
                    >
                      {word}
                    </button>
                    <div data-lane={r.id} className="relative" style={{ width: lane }}>
                      {r.keys
                        .filter((k) => k.ch === ch)
                        .map((k) => keyMark([k], k.frame, on, `${r.label} ${word}`))}
                    </div>
                  </div>
                ))
              : null}
            {opened
              ? mine.map((l) => (
                  <LayerLine
                    key={`layer:${l.id}`}
                    row={l}
                    lane={lane}
                    per={per}
                    keySel={keySel}
                    on={pickedLayers.has(l.id)}
                    onPick={onPickLayer}
                    nested
                  />
                ))
              : null}
          </Fragment>
        );
      })}
    </>
  );
});

/** A layer row's line: on its own (the draw order), or `nested` under its joint's row. */
function LayerLine({
  row: r,
  lane,
  per,
  keySel,
  on,
  onPick,
  nested,
}: {
  row: SheetLayerRow;
  lane: number;
  per: number;
  keySel: ReadonlySet<string>;
  /** Its layer is picked. */
  on: boolean;
  onPick: (row: string) => void;
  nested?: boolean;
}) {
  return (
    <div className={cn(ROW, on ? "bg-selected" : nested && "bg-surface-2/40")}>
      <button
        type="button"
        aria-pressed={on}
        onClick={() => onPick(r.id)}
        className={cn(
          ROW_LABEL,
          on ? "bg-[color-mix(in_srgb,var(--accent)_10%,var(--bg))]" : "bg-bg",
          nested ? "pl-9 text-2xs" : "pl-7 text-xs",
          on ? "text-accent" : nested ? "text-muted hover:text-fg" : "text-fg",
        )}
        style={{ width: LABEL }}
      >
        <span className="truncate">{r.label}</span>
      </button>
      <div data-lane={`layer:${r.id}`} className="relative" style={{ width: lane }}>
        {r.keys.map((k) => (
          <span
            key={k.id}
            data-keys={JSON.stringify([k.id])}
            data-frame={k.frame}
            data-layer={r.id}
            title={`${r.label} · ${k.kind === "look" ? `shows ${k.label}` : k.kind === "color" ? "colour" : k.kind === "order" ? "draw order" : k.label} · frame ${pad2(k.frame)} · double-click to remove`}
            className={cn(
              "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-pointer",
              k.kind === "look"
                ? "size-2 rounded-[1px] bg-iris hover:bg-fg"
                : k.kind === "color"
                  ? "size-2.5 rounded-full border border-line-2"
                  : k.kind === "order"
                    ? "h-3 w-1 rounded-[1px] bg-muted hover:bg-fg"
                    : k.kind === "bend"
                      ? "size-2 rotate-45 rounded-[1px] border border-accent hover:bg-fg"
                      : "size-2 rotate-45 rounded-[1px] bg-accent hover:bg-fg",
              keySel.has(k.id) && "ring-2 ring-accent",
            )}
            style={{
              left: PAD + k.frame * per,
              ...(k.kind === "color" ? { background: k.label } : {}),
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** While playing, only the playhead re-renders each frame; the rows stay still. */
function Playhead({
  read,
  on,
  frame,
  x,
}: {
  read: (() => number) | undefined;
  on: boolean;
  frame: number;
  x: (f: number) => number;
}) {
  const f = useLive(() => (read && on ? read() : frame), on && read !== undefined);
  return (
    <div
      className="pointer-events-none absolute top-0 bottom-0 z-30 w-px bg-accent"
      style={{ left: LABEL + x(f) }}
    >
      <span className="absolute top-1 left-1/2 -translate-x-1/2 rounded-[var(--radius-small)] bg-accent px-1 font-mono text-2xs font-semibold text-accent-fg">
        {pad2(f)}
      </span>
    </div>
  );
}
