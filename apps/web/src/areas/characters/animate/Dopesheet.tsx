import type { CurveChannel } from "@mosim/runtime/rig";
import { Fragment, memo, useCallback, useEffect, useRef, useState } from "react";
import { dragRef, spotRef } from "@/data/attach";
import {
  Button,
  ContextMenu,
  IconButton,
  type MenuItem,
  PanelHead,
  Segmented,
  Select,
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
  /** What its label drags into Ask Mosim as. */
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
  keys: {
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
/** A pose card's width on the timeline. */
const CARD_W = 56;
const PAD = 16;
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500];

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
 * The move's timeline (doc 19, Animate): a head (rows to show, length, zoom, + Beat), a frame
 * ruler, the key poses as cards with their picture (the gap between two says how the motion
 * travels; click to change it), the beats, then one row per keyed joint, with a playhead. A
 * joint's own keys are solid and can be picked (click, Shift-click, or drag a box), slid, copied,
 * pasted and eased (right-click); the hollow marks are where its poses move it. A joint opens into
 * one line per channel. The transport sits in the character's bar.
 */
export function Dopesheet({
  file,
  view,
  onView,
  curves,
  loop,
  onLoop,
  layers,
  onLayerKey,
  onDeleteKeys,
  onScaleKeys,
  fps,
  total,
  frame,
  liveFrame,
  playing,
  poses,
  rows,
  filter,
  filters,
  onFilter,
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
  /** A layer key clicked (picks it), slid to a frame, or double-clicked away. */
  onLayerKey: (
    row: string,
    key: SheetLayerRow["keys"][number],
    action: { pick: true } | { to: number; done: boolean } | { remove: true },
  ) => void;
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
  filter: string;
  filters: { value: string; label: string }[];
  onFilter: (value: string) => void;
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
  onSelectPose: (index: number, extend: boolean) => void;
  onRetimePose: (index: number, frame: number, done: boolean) => void;
  /** Cycles how the motion travels into this pose. */
  onSpacing: (index: number) => void;
  onAddPose: (frame: number) => void;
  /** Jump to the pose before or after the playhead. */
  onStepPose: (dir: 1 | -1) => void;
  onSelectEffect: (index: number) => void;
  onMoveEffect: (index: number, frame: number, done: boolean) => void;
  onAddEffect: (frame: number) => void;
}) {
  const [scroller, view_] = useWidth<HTMLDivElement>();
  const [zoom, setZoom] = useState(1);
  const end = Math.max(1, total);
  const lane = Math.max(240, (view_ - LABEL) * zoom);
  const per = (lane - PAD * 2) / end;
  const x = (f: number) => PAD + f * per;
  const frameAt = (e: { clientX: number }, el: Element) => {
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(end, Math.round((e.clientX - r.left - PAD) / per)));
  };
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
  /** A drag on the keys: sliding picked keys, or a box picking them. */
  const keyDrag = useRef<
    | {
        kind: "slide";
        x: number;
        ids: string[];
        by: number;
        frame: number;
        row: string;
        mode: SlideMode;
      }
    | { kind: "box"; x: number; y: number; add: boolean; moved: boolean; frame: number }
    | null
  >(null);
  const [band, setBand] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  // Stable handlers, so the joint rows (the bulk of a big move) skip re-rendering on scrub.
  const latest = useRef({ onScrub, onSelectRow });
  latest.current = { onScrub, onSelectRow };
  const scrub = useCallback((f: number) => latest.current.onScrub(f), []);
  const selectRow = useCallback((id: string | null) => latest.current.onSelectRow(id), []);
  const step = STEPS.find((s) => s * per >= 28) ?? 1000;
  const ticks: number[] = [];
  for (let f = 0; f <= end; f += step) ticks.push(f);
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
      if (open.has(r.id) && chans.length)
        for (const [ch] of chans) {
          if (mark(r.keys.filter((k) => k.ch === ch))) {
            top = Math.min(top, y);
            bottom = y + ROW_H;
          }
          y += ROW_H;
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
          <>
            <span className="mr-2 hidden truncate text-2xs text-faint 2xl:inline">
              {view === "keys"
                ? "Double-click to add a pose or beat · drag keys to slide them (Alt: later keys too) · right-click to ease"
                : "Drag keys and their handles · right-click for presets"}
            </span>
            <Slider
              label="Timeline zoom"
              className="w-20"
              value={zoom}
              min={1}
              max={8}
              step={0.25}
              onChange={setZoom}
            />
            <span aria-hidden className="mx-1.5 h-4 w-px bg-line-2" />
            <Button size="sm" variant="ghost" icon={Plus} onClick={() => onAddEffect(frame)}>
              Beat
            </Button>
          </>
        }
      >
        {view === "keys" ? (
          <Select
            size="sm"
            label="Rows to show"
            value={filter}
            onChange={onFilter}
            options={filters}
            className="ml-2 w-40"
          />
        ) : null}
        <span className="ml-1 font-mono text-2xs text-faint tabular-nums">
          {end} f · {(end / fps).toFixed(2)} s
        </span>
      </PanelHead>

      <div ref={scroller} className="relative min-h-0 flex-1 overflow-auto">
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
                if (loopDrag.current) setLoopAt(frameAt(e, e.currentTarget));
                else onScrub(frameAt(e, e.currentTarget));
              }}
              onPointerUp={() => {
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
              {/* Poses */}
              <div className={cn(rowCls, "h-[72px] bg-surface-2/50")}>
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
                    <span className="ml-auto font-mono text-2xs text-faint">{poses.length}</span>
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
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          (e.currentTarget as Element).setPointerCapture(e.pointerId);
                          drag.current = { x: e.clientX, moved: false };
                        }}
                        onPointerMove={(e) => {
                          const d = drag.current;
                          if (!d || e.buttons !== 1 || p.locked || first) return;
                          if (!d.moved && Math.abs(e.clientX - d.x) < 4) return;
                          d.moved = true;
                          const laneEl = e.currentTarget.parentElement;
                          if (laneEl) onRetimePose(p.index, Math.max(1, frameAt(e, laneEl)), false);
                        }}
                        onPointerUp={(e) => {
                          const d = drag.current;
                          drag.current = null;
                          const laneEl = e.currentTarget.parentElement;
                          if (d?.moved && laneEl)
                            onRetimePose(p.index, Math.max(1, frameAt(e, laneEl)), true);
                          else onSelectPose(p.index, e.shiftKey);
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
              <div className={cn(rowCls, "h-7")}>
                <div
                  className={labelCls}
                  style={{ width: LABEL }}
                  {...dragRef(spotRef(file, "/beats"), "Beats")}
                >
                  <ZapIcon className="size-3.5 text-iris" aria-hidden />
                  <span className="text-xs font-semibold text-fg">Beats</span>
                  <span className="ml-auto font-mono text-2xs text-faint">{effects.length}</span>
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
                          b.selected ? "border-accent bg-selected-2 text-fg" : EFFECT_TONE[b.kind],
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
                          if (d?.moved && laneEl) onMoveEffect(b.index, frameAt(e, laneEl), true);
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
              <ContextMenu items={keyMenu}>
                {/* biome-ignore lint/a11y/noStaticElementInteractions: keys are picked, slid and double-clicked away */}
                <div
                  ref={keysBox}
                  className="relative"
                  onPointerDown={(e) => {
                    const el = e.target as HTMLElement;
                    const keyEl = el.closest<HTMLElement>("[data-keys]");
                    const laneEl = el.closest<HTMLElement>("[data-lane]");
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
                      keyDrag.current = {
                        kind: "slide",
                        x: e.clientX,
                        ids: all ? [...keySel] : ids,
                        by: 0,
                        frame: Number(keyEl.dataset.frame ?? frameHere),
                        row,
                        mode,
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
                  onPointerUp={() => {
                    const d = keyDrag.current;
                    keyDrag.current = null;
                    setBand(null);
                    if (!d) return;
                    if (d.kind === "slide") {
                      if (d.by !== 0) onMoveKeys(d.ids, d.by, true, d.mode);
                      else {
                        scrub(d.frame);
                        selectRow(d.row);
                      }
                    } else if (!d.moved) {
                      if (!d.add) onSelectKeys([], "replace");
                      scrub(d.frame);
                    }
                  }}
                  onDoubleClick={(e) => {
                    const keyEl = (e.target as HTMLElement).closest<HTMLElement>("[data-keys]");
                    if (keyEl) onDeleteKeys(JSON.parse(keyEl.dataset.keys ?? "[]") as string[]);
                  }}
                >
                  <JointRows
                    rows={rows}
                    lane={lane}
                    per={per}
                    selected={selectedRow}
                    onSelect={selectRow}
                    keySel={keySel}
                    open={open}
                    onOpen={flip}
                  />
                  {band ? (
                    <div
                      className="pointer-events-none absolute z-20 rounded-[2px] border border-accent/70 bg-accent/10"
                      style={{ left: band.x, top: band.y, width: band.w, height: band.h }}
                    />
                  ) : null}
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
              </ContextMenu>
              {layers.map((r) => (
                <div key={`layer:${r.id}`} className={cn(rowCls, "h-6")}>
                  <div className={cn(labelCls, "pl-7 text-xs text-fg")} style={{ width: LABEL }}>
                    <span className="truncate">{r.label}</span>
                  </div>
                  <div className="relative" style={{ width: lane }}>
                    {r.keys.map((k) => (
                      // biome-ignore lint/a11y/noStaticElementInteractions: layer keys are picked, slid and double-clicked away
                      <span
                        key={`${k.kind}${k.at}`}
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
                        )}
                        style={{
                          left: x(k.frame),
                          ...(k.kind === "color" ? { background: k.label } : {}),
                        }}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.currentTarget.setPointerCapture(e.pointerId);
                          drag.current = { x: e.clientX, moved: false };
                        }}
                        onPointerMove={(e) => {
                          const d = drag.current;
                          if (!d || e.buttons !== 1) return;
                          if (!d.moved && Math.abs(e.clientX - d.x) < 4) return;
                          d.moved = true;
                          const laneEl = e.currentTarget.parentElement;
                          if (laneEl) onLayerKey(r.id, k, { to: frameAt(e, laneEl), done: false });
                        }}
                        onPointerUp={(e) => {
                          const d = drag.current;
                          drag.current = null;
                          const laneEl = e.currentTarget.parentElement;
                          if (d?.moved && laneEl)
                            onLayerKey(r.id, k, { to: frameAt(e, laneEl), done: true });
                          else onLayerKey(r.id, k, { pick: true });
                        }}
                        onDoubleClick={() => onLayerKey(r.id, k, { remove: true })}
                      />
                    ))}
                  </div>
                </div>
              ))}
              {rows.length === 0 && layers.length === 0 ? (
                <div className={cn(rowCls, "h-14")}>
                  <div className={labelCls} style={{ width: LABEL }} />
                  <p className="self-center px-4 text-xs text-faint">
                    No joints keyed here yet. Pick a pose and drag a dot on the character.
                  </p>
                </div>
              ) : null}
              <div className="flex-1" />
            </>
          )}

          {loop ? (
            <>
              <div
                className="pointer-events-none absolute top-6 bottom-0 z-[15] bg-bg/45"
                style={{ left: LABEL, width: x(loop.from) }}
              />
              <div
                className="pointer-events-none absolute top-6 right-0 bottom-0 z-[15] bg-bg/45"
                style={{ left: LABEL + x(loop.to) }}
              />
            </>
          ) : null}
          <Playhead read={liveFrame} on={playing} frame={frame} x={x} />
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
  lane,
  per,
  selected,
  onSelect,
  keySel,
  open,
  onOpen,
}: {
  rows: SheetRow[];
  lane: number;
  per: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  keySel: ReadonlySet<string>;
  open: ReadonlySet<string>;
  onOpen: (id: string) => void;
}) {
  const keyMark = (keys: SheetKey[], frame: number, on: boolean, label: string) => {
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
        const byFrame = new Map<number, SheetKey[]>();
        for (const k of r.keys) byFrame.set(k.frame, [...(byFrame.get(k.frame) ?? []), k]);
        const chans = CHANNEL_WORDS.filter(([ch]) => r.keys.some((k) => k.ch === ch));
        const opened = open.has(r.id) && chans.length > 0;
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
                {chans.length ? (
                  <button
                    type="button"
                    aria-label={opened ? `Close ${r.label}` : `Open ${r.label}'s channels`}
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
                {r.fixed.map((f) => (
                  <span
                    key={`f${f}`}
                    data-fixed={f}
                    title={`${r.label} · moved by a pose at frame ${pad2(f)}`}
                    className={cn(
                      "absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-pointer rounded-[1.5px] border",
                      on ? "border-accent/70" : "border-faint hover:border-fg",
                    )}
                    style={{ left: PAD + f * per }}
                  />
                ))}
                {[...byFrame].map(([f, keys]) => keyMark(keys, f, on, r.label))}
              </div>
            </div>
            {opened
              ? chans.map(([ch, word]) => (
                  <div key={`${r.id}|${ch}`} className={cn(ROW, "bg-surface-2/40")}>
                    <div
                      className={cn(ROW_LABEL, "bg-bg pl-9 text-2xs text-muted")}
                      style={{ width: LABEL }}
                    >
                      {word}
                    </div>
                    <div data-lane={r.id} className="relative" style={{ width: lane }}>
                      {r.keys
                        .filter((k) => k.ch === ch)
                        .map((k) => keyMark([k], k.frame, on, `${r.label} ${word}`))}
                    </div>
                  </div>
                ))
              : null}
          </Fragment>
        );
      })}
    </>
  );
});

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
