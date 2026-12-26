import {
  applyClip,
  CH,
  CHANNELS,
  type CurveChannel,
  type CurveSet,
  DEFAULT_MIX,
  drawBounds,
  drawList,
  hexColor,
  type KeyKind,
  type Pt,
  type ResolveRegion,
  Rig,
  RigPlayer,
  wrapDeg,
} from "@daichi/runtime/rig";
import {
  type BakedMove,
  bakeMove,
  feelTiming,
  type Goal,
  goalsOf,
  type MoveFile,
  mirrorPose,
  type PoseFile,
  ROLES,
  retimePose,
  shiftLoop,
  timeOfFrame,
} from "@daichi/runtime/tools/anim";
import { Fragment, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import {
  type Box,
  Commentable,
  type Pt as FeedbackPt,
  type Surface,
  useComments,
} from "@/comments";
import { dragRef, spotRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { useProjectId } from "@/data/project";
import type { MoveEntry } from "@/generated/MoveEntry";
import {
  AxisField,
  Badge,
  Button,
  ColorPicker,
  confirmDelete,
  FloatBar,
  FloatDivider,
  IconButton,
  InspectorSection,
  Menu,
  type MenuItem,
  NumberField,
  PanelHead,
  PanelToggle,
  Popover,
  PropGrid,
  PropLabel,
  Resizable,
  Segmented,
  Select,
  Slider,
  Switch,
  Tabs,
} from "@/kit";
import {
  Copy,
  FlipHorizontal,
  Hand,
  type IconType,
  MaximizeIcon,
  MeshIcon,
  MoreHorizontal,
  Move,
  Pause,
  Pencil,
  Play,
  RefreshIcon,
  RotateCw,
  ScalingIcon,
  Scissors,
  ShearIcon,
  SkipEndIcon,
  Sparkles,
  StepForward,
  Trash2,
} from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { useUndoKeys } from "@/lib/history";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { Usages } from "../../shared/Usages";
import type { GraphChannel } from "../animate/CurveGraph";
import {
  CHANNEL_WORDS,
  Dopesheet,
  type SheetLayerRow,
  type SheetRow,
  type SlideMode,
} from "../animate/Dopesheet";
import { EffectPanel, Stepper } from "../animate/EffectPanel";
import { LayerSetup } from "../animate/LayerSetup";
import { PinFigure } from "../animate/PinFigure";
import { type DragToggle, type SheetFilter, SheetTools } from "../animate/SheetTools";
import { plainOf, SpacingPicker } from "../animate/SpacingPicker";
import { useSounds } from "../animate/sounds";
import { useBodyKey, usePoseThumbs } from "../animate/thumbs";
import {
  EFFECT_WORDS,
  effectKind,
  FEEL_WORDS,
  KIND_WORDS,
  type PlainSpacing,
  partName,
  poseName,
  ROLE_WORDS,
  roleOf,
  title,
} from "../animate/words";
import { CharacterBar } from "../bar";
import { DeleteDialog } from "../DeleteDialog";
import { dropDraft, useDraft, useDraftsUndo } from "../drafts";
import { OutfitPicker } from "../outfits/OutfitPicker";
import { useWornOutfits, wornIn } from "../outfits/worn";
import { characterPath } from "../rig/assets";
import { PickPath, StayPut, ViewSwitches } from "../rig/CanvasView";
import { OthersOnStage, RigStage, type StageApi, useLive } from "../rig/RigStage";
import type { BodyKit } from "../rig/useBody";
import { JointNumbers } from "../scene/JointNumbers";
import { subtree } from "../scene/jointEdits";
import { useJointView } from "../scene/jointView";
import { useQuickPicks } from "../scene/quickPicks";
import { BendGizmo } from "./BendGizmo";
import { type Axes, type JointEdit, JointGizmo, type JointTool, nudgeEdits } from "./JointGizmo";
import { keepChildren } from "./jointSpace";
import {
  adjustKeys,
  changedChannels,
  channelCurve,
  cleanKeys,
  curveKindOf,
  deleteKeys,
  type EasePreset,
  easeKeys,
  isJointKey,
  jointKeyFrames,
  jointValues,
  KEYED_CHANNELS,
  type KeyedChannel,
  type KeyId,
  keyJoint,
  keyState,
  lastKeyFrame,
  nudgeKeyValues,
  offsetKeys,
  ownKeys,
  scaleKeys,
  setCurveKind,
  setKeyKind,
  setKeySlopes,
  slideKeys,
  unkeyJoint,
} from "./keying";
import {
  type AmountField,
  adjustColorKeys,
  amountAt,
  amountKeyedAt,
  bendAt,
  bendKeyedAt,
  colorAt,
  deleteLayerKey,
  keyAmount,
  keyBend,
  keyColor,
  keyLook,
  keyOrder,
  layerKeyedAt,
  layerRows,
  lookAt,
  orderAt,
  unkeyLayer,
} from "./layerKeys";
import { leanOf, leanPose } from "./lean";
import {
  copyPicked,
  deletePicked,
  duplicatePicked,
  layerId,
  layerOf,
  type PickClip,
  pastePicked,
  poseId,
  poseOf,
  slidePicked,
} from "./picks";
import { ShiftLoopDialog } from "./ShiftLoop";

/** Step back: the step-forward glyph, mirrored. */
function StepBack(props: React.ComponentProps<typeof StepForward>) {
  return <StepForward {...props} className={cn(props.className, "-scale-x-100")} />;
}

export { title };

/** A move's file name from a typed one: lowercase, spaces as dashes, a number added when taken. */
export function moveName(typed: string, taken: readonly string[]): string {
  const base =
    typed
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "move";
  let name = base;
  for (let i = 2; taken.includes(name); i++) name = `${base}-${i}`;
  return name;
}

/**
 * Makes a blank move from a typed name (lowercase, spaces as dashes, a number added when taken)
 * and returns its name: an action from the stance, posed on the timeline after.
 */
export async function createMove(project: string, id: string, typed: string, taken: string[]) {
  const name = moveName(typed, taken);
  const data: MoveFile = {
    name,
    kind: "action",
    fps: 30,
    length: 30,
    poses: [{ at: 0, role: "ready" }],
  };
  await rpc("anim.move.save", { project, id, name, data: data as never });
  return name;
}

function useMoveDraft(id: string, entry: MoveEntry) {
  const project = useProjectId();
  const saved = entry.data as unknown as MoveFile;
  const write = useCallback(
    async (data: MoveFile) => {
      if (project)
        await rpc("anim.move.save", {
          project,
          id,
          name: entry.name,
          data: data as never,
        });
    },
    [project, id, entry.name],
  );
  // Written on Save; the file's own changes come in under what is unsaved here.
  const h = useDraft(`${project}/${id}/move/${entry.name}`, saved, write);
  /**
   * `local`: preview only (a drag in progress); the next commit is the undo step. `merge` joins
   * quick repeats (an arrow key held) into one step.
   */
  const commit = useCallback(
    (edit: MoveFile, local = false, merge?: string) => {
      // A key past the end pushes the end out to it; an end that sat on the last key follows it
      // back when that key moves earlier or goes (as in Spine). A hold set after it stays.
      const last = Math.ceil(lastKeyFrame(edit));
      const was = h.present;
      const pinned =
        edit.length === was.length && was.length === Math.ceil(lastKeyFrame(was)) && last >= 1;
      const next =
        last > edit.length || (pinned && last < edit.length) ? { ...edit, length: last } : edit;
      if (local) h.preview(next);
      else h.record(next, merge ? { merge } : undefined);
    },
    [h.present, h.preview, h.record],
  );
  return { draft: h.present, commit };
}

/** Whole frames where poses or layers move each joint (its own keys are `ownKeys`). */
function fixedFrames(move: MoveFile, timedAt: Map<number, number>): Map<string, Set<number>> {
  const timing = feelTiming(move);
  const out = new Map<string, Set<number>>();
  const add = (name: string, f: number) => {
    const set = out.get(name) ?? new Set<number>();
    set.add(Math.round(f));
    out.set(name, set);
  };
  move.poses.forEach((p, i) => {
    for (const name of Object.keys(goalsOf(p))) add(name, timedAt.get(i) ?? p.at);
  });
  const curves: CurveSet[] = (move.layers ?? []).map((l) => l.curves);
  for (const set of curves)
    for (const [joint, chans] of Object.entries(set))
      for (const keys of Object.values(chans ?? {}))
        for (const key of keys ?? []) add(joint, timeOfFrame(key[0], move, timing));
  return out;
}

/** How the motion travels into a pose, in the order a click on the timeline cycles them. */
const SPACING_CYCLE: PlainSpacing[] = ["snap", "smooth", "hold", "linear"];

/**
 * One move open (doc 19): the moves list, the stage, the inspector and the
 * timeline (with the transport). Dragging a dot poses the picked pose; with Auto-key on, dragging
 * between poses adds a pose there first, so posing by hand needs no setup. Big moves stay quick:
 * the timeline's joint rows don't redraw while playing or scrubbing, and while playing only the
 * stage and playhead update.
 */
export function MoveWorkspace({
  kit,
  entry,
  side,
  active = true,
}: {
  kit: BodyKit;
  entry: MoveEntry;
  /** Off while hidden: its shortcuts and selection sleep. */
  active?: boolean;
  /** The list on the left, told which joint is picked and which the move keys. */
  side: (props: {
    picked: string[];
    onPick: (names: string[]) => void;
    keyed: Set<string>;
    pieces: string[];
    onPickPieces: (names: string[]) => void;
  }) => ReactNode;
}) {
  const { built, poser, id } = kit;
  const project = useProjectId();
  const navigate = useApp((s) => s.navigate);
  const select = useApp((s) => s.select);
  const { draft: move, commit } = useMoveDraft(id, entry);
  // One undo list with Build's: this move, the scene and the joints (latest first).
  const undoAll = useDraftsUndo([
    `${project}/${id}/move/${entry.name}`,
    `${project}/${id}/scene`,
    `${project}/${id}/body`,
  ]);
  useUndoKeys(undoAll, active);
  const jointView = useJointView(id);
  const fps = move.fps ?? 30;
  const [playing, setPlaying] = useState(false);
  // Playback loops by default, as in Spine (a screen choice: the move's kind is its own).
  const [loop, setLoop] = useState(true);
  const [arcs, setArcs] = useStageView("arcs");
  const [autoKey, setAutoKey] = useStageView("autoKey");
  /** The bones drawn over the art (off: only the picked part and the one under the pointer). */
  const bones = jointView.shows("bones");
  const [onion, setOnion] = useStageView("onion");
  const [silhouette, setSilhouette] = useStageView("silhouette");
  const [xray, setXray] = useStageView("xray");
  const [still, setStill] = useStageView("still");
  const [fit, setFit] = useState(0);
  /** What F framed (rig space); none frames the whole character. */
  const [focus, setFocus] = useState<{ box: ViewBox; n: number } | null>(null);
  const [frame, setFrame] = useState(0);
  const [poseIndex, setPoseIndex] = useState<number | null>(0);
  const [beatIndex, setBeatIndex] = useState<number | null>(null);
  /** The picked parts; the first leads (the inspector, the timeline row, the handles). */
  const [picked, setPicked] = useState<string[]>([]);
  useQuickPicks(
    id,
    picked,
    (names) => setPicked(names),
    (name) => Boolean(kit.body?.joints.some((j) => j.name === name)),
    active,
  );
  const joint = picked[0] ?? null;
  const setJoint = useCallback((name: string | null) => setPicked(name ? [name] : []), []);
  /** The picked layers (pieces, from the list; the first leads): their picture, colour and order
   * key here. Picking layers lets go of the joints, and picking a joint lets go of the layers. */
  const [pieces, setPieces] = useState<string[]>([]);
  const piece = pieces[0] ?? null;
  /** The timeline's picked keys. */
  const [keySel, setKeySel] = useState<ReadonlySet<KeyId>>(new Set());
  /** A drag on keys in progress (a slide, a stretch, a bend): the move it began from. */
  const slide = useRef<{ base: MoveFile; ids: KeyId[] } | null>(null);
  /** Keys or Curves at the bottom, and the curves hidden there. */
  const sheet = useStageViews((s) => s.sheet);
  const [hiddenCurves, setHiddenCurves] = useState<ReadonlySet<string>>(new Set());
  /** The part of the move playback loops over (screen only). */
  const [loopRange, setLoopRange] = useState<{
    from: number;
    to: number;
  } | null>(null);
  /** Playback: speed, stepped (key to key), and a move to play into (mix preview). */
  const speed = useStageViews((s) => s.speed);
  const stepped = useStageViews((s) => s.stepped);
  const [then, setThen] = useState<string | null>(null);
  const ghostOpts = useStageViews((s) => s.ghosts);
  /** Pose drags the dots; Move, Turn, Size and Shear pick a part and key it at the frame on screen. */
  const tool = useStageViews((s) => s.tool);
  const axes = useStageViews((s) => s.axes);
  const bendSize = useStageViews((s) => s.bendSize);
  const setTool = useCallback((t: StageTool) => useStageViews.setState({ tool: t }), []);
  /** The timeline's filter (null: everything) and its drag toggles (Spine's Shift, Offset, Adjust). */
  const sheetFilter = useStageViews((s) => s.sheetFilter);
  const toggles = useStageViews((s) => s.toggles);
  const [deleting, setDeleting] = useState(false);
  /** The Shift loop box is open. */
  const [shifting, setShifting] = useState(false);
  /** The inspector shows what is picked, or the whole move. */
  const [tab, setTab] = useState<"picked" | "move">("picked");
  const time = useRef(0);
  /** Comment mode (doc 32): a box drawn on the stage is a comment at the frame on screen. */
  const commenting = useComments((s) => s.on);
  /** The panels around the stage, hidden to give the stage room (kept per machine). */
  const [panels, setPanels] = usePanels();
  const [ghostMenu, setGhostMenu] = useState(false);

  const baked = useMemo<BakedMove | null>(() => {
    if (!poser) return null;
    try {
      return bakeMove(poser, move);
    } catch (e) {
      console.error(e);
      return null;
    }
  }, [poser, move]);
  const bodyKey = useBodyKey(kit.body);
  const thumbs = usePoseThumbs(kit, bodyKey, move, baked);
  const rig = useMemo(() => (built ? new Rig(built.rig) : null), [built]);
  const ghost = useMemo(() => (built ? new Rig(built.rig) : null), [built]);
  // The outfits picked in the top bar (or in Build) are worn on the stage, top to bottom.
  const [wornAll, setWorn] = useWornOutfits(id);
  const outfits = useMemo(() => (kit.body?.outfits ?? []).map((o) => o.name), [kit.body?.outfits]);
  const worn = useMemo(() => wornIn(outfits, wornAll), [outfits, wornAll]);
  useEffect(() => {
    rig?.wear(worn);
    ghost?.wear(worn);
  }, [rig, ghost, worn]);

  // Two or more poses picked on the timeline: the frames they span (Ask Agent works on them).
  const range = useMemo(() => {
    const ps = [...keySel].flatMap((id) => poseOf(id) ?? []);
    const at = (i: number) => move.poses[i]?.at ?? 0;
    ps.sort((a, b) => at(a) - at(b));
    return ps.length > 1 ? selectedRange(move.poses, ps[0] ?? null, ps.at(-1) ?? null) : null;
  }, [move.poses, keySel]);
  useEffect(() => {
    if (!active) return;
    select({
      ref: `move:${id}/${move.name}`,
      label: `${id} · ${move.name}`,
      detail: range
        ? `frames ${range.from}–${range.to}`
        : poseIndex !== null
          ? `pose ${poseIndex + 1} at frame ${move.poses[poseIndex]?.at ?? 0}`
          : `frame ${frame}`,
      context: selectionContext(move.poses, range, poseIndex, frame),
    });
  }, [active, id, move.name, poseIndex, frame, move.poses, range, select]);
  // Picking a joint lets go of the layers.
  useEffect(() => {
    if (picked.length) setPieces([]);
  }, [picked]);
  // Picking something shows it; picking nothing shows the whole move.
  useEffect(() => {
    setTab(poseIndex !== null || beatIndex !== null || joint || piece ? "picked" : "move");
  }, [poseIndex, beatIndex, joint, piece]);

  const total = baked?.frames ?? move.length;
  // While playing, the playhead lives in `time` (read by the stage, timeline and clock each
  // frame); `frame` catches up when it stops, so the panels around don't redraw every frame.
  const togglePlay = () => {
    mixing.current = null;
    if (playing) setFrame(Math.round(time.current * fps));
    else if (loopRange && (frame < loopRange.from || frame >= loopRange.to))
      time.current = loopRange.from / fps;
    else if (time.current >= (baked?.clip.length ?? 0) - 1e-3) time.current = 0;
    setPlaying((p) => !p);
  };
  /** Mix preview: this move playing into `then` on the game's own player, round and round. */
  const mixing = useRef<{ player: RigPlayer; t: number } | null>(null);
  const thenEntry = then ? kit.anim?.moves.find((m) => m.name === then && !m.error) : undefined;
  const thenBaked = useMemo(() => {
    if (!poser || !thenEntry) return null;
    try {
      return bakeMove(poser, thenEntry.data as unknown as MoveFile);
    } catch {
      return null;
    }
  }, [poser, thenEntry]);
  const mixes = useMixes(id);
  const mixTime = then
    ? (mixes[`${move.name}→${then}`] ?? mixes[`*→${then}`] ?? DEFAULT_MIX)
    : DEFAULT_MIX;
  /** Frames playback holds on when stepped: every pose and key. */
  const holds = useRef<number[]>([]);
  const liveFrame = useCallback(() => time.current * fps, [fps]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest("input, textarea, [role=slider]")) return;
      const k = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === "Escape" && commenting) {
        // Comment mode ends on its own.
      } else if (e.key === "Escape") {
        if (keySel.size) setKeySel(new Set());
        else setPicked([]);
      } else if (mod && !e.altKey && k === "c" && keySel.size) {
        e.preventDefault();
        copyPick();
        toast(`Copied ${keySel.size === 1 ? "1 key" : `${keySel.size} keys`}`);
      } else if (mod && !e.altKey && k === "x" && keySel.size) {
        e.preventDefault();
        cutKeys();
      } else if (mod && e.shiftKey && !e.altKey && k === "l") {
        e.preventDefault();
        keyShown();
      } else if (mod && !e.altKey && k === "c" && picked.length) {
        // No keys picked: the picked parts' pose at this frame.
        e.preventDefault();
        const parts = picked.flatMap((n) => {
          const v = valuesOf(n);
          return v ? [{ joint: n, values: v }] : [];
        });
        if (!parts.length) return;
        clip = { parts };
        toast(
          parts.length === 1
            ? `Copied ${partName(parts[0]?.joint ?? "")}'s pose`
            : `Copied ${parts.length} parts' pose`,
        );
      } else if (mod && !e.altKey && k === "d" && keySel.size) {
        // The picked keys again, starting the frame after the last of them.
        e.preventDefault();
        const copy = duplicatePicked(move, keySel);
        if (!copy.ids.length) return;
        commit(copy.move);
        setKeySel(new Set(copy.ids));
      } else if (mod && !e.altKey && k === "a") {
        e.preventDefault();
        selectAll();
      } else if (mod && !e.altKey && k === "v" && clip?.picks) {
        e.preventDefault();
        pasteClip();
      } else if (mod && !e.altKey && k === "v" && clip?.parts?.length) {
        // One part's pose goes onto every picked part; several go back onto the same names.
        e.preventDefault();
        const [one] = clip.parts;
        const edits =
          clip.parts.length === 1 && one && picked.length
            ? picked.map((joint) => ({ joint, want: one.values }))
            : clip.parts.map((p) => ({ joint: p.joint, want: p.values }));
        editJoints(edits.filter((x) => (built?.joint(x.joint) ?? -1) >= 0));
      } else if (!mod && !e.altKey && k === "k" && picked.length) {
        keyPicked();
      } else if (!mod && !e.altKey && (e.key === "[" || e.key === "]") && tool === "bend") {
        // The Bend brush smaller or bigger.
        e.preventDefault();
        const n = useStageViews.getState().bendSize;
        useStageViews.setState({
          bendSize: Math.max(4, Math.min(400, Math.round(e.key === "]" ? n * 1.25 : n / 1.25))),
        });
      } else if (!mod && !e.altKey && (e.key === "[" || e.key === "]") && piece) {
        // The picked layer nearer the front or back from this frame (Shift: all the way).
        e.preventDefault();
        stepOrder(e.key === "]" ? (e.shiftKey ? "front" : 1) : e.shiftKey ? "back" : -1);
      } else if (!mod && (e.key === "Home" || e.key === "End")) {
        e.preventDefault();
        scrubTo(e.key === "Home" ? 0 : total);
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && k === "f") {
        // Frame the picked part (and what hangs from it), or the whole character.
        const box = joint && rig && built ? partBox(rig, kit.resolve, joint, built.height) : null;
        setFocus(box ? { box, n: (focus?.n ?? 0) + 1 } : null);
        setFit((n) => n + 1);
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && k in TOOL_KEYS) {
        setTool(TOOL_KEYS[k] ?? "pose");
      } else if ((e.key === "Delete" || e.key === "Backspace") && keySel.size) {
        e.preventDefault();
        dropKeys([...keySel]);
      } else if ((e.key === "Delete" || e.key === "Backspace") && joint && jointKeys.has(frame)) {
        e.preventDefault();
        commit(unkeyJoint(move, joint, frame));
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        pieces.some((p) => layerKeyedAt(move, p, frame))
      ) {
        e.preventDefault();
        unkeyPieces();
      } else if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (e.key.startsWith("Arrow") && picked.length && !playing && !mod && !e.altKey) {
        // A part picked: arrows nudge it (as the stage tool does), keyed at this frame.
        e.preventDefault();
        if (!rig) return;
        const dx = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        const dy = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
        editJoints(nudgeEdits(rig, picked, valuesOf, tool, dx, dy, e.shiftKey), false, "nudge");
      } else if (
        !mod &&
        (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "," || e.key === ".")
      ) {
        // Nothing picked (or , and . always): a frame back or on.
        setPlaying(false);
        const on = e.key === "ArrowRight" || e.key === ".";
        const f = Math.max(0, Math.min(total, Math.round(time.current * fps) + (on ? 1 : -1)));
        time.current = f / fps;
        setFrame(f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Timed poses (after feel) by written index, for the playhead and the dopesheet.
  const timedAt = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of baked?.poses ?? []) m.set(p.index, p.at);
    return m;
  }, [baked]);
  const order = useMemo(
    () =>
      move.poses.map((p, i) => ({ p, i, at: timedAt.get(i) ?? p.at })).sort((a, b) => a.at - b.at),
    [move.poses, timedAt],
  );
  const editing =
    !playing && poseIndex !== null && Math.abs(frame - (timedAt.get(poseIndex) ?? -99)) < 0.51;
  const pose = poseIndex !== null ? move.poses[poseIndex] : undefined;
  const solved = baked?.poses.find((p) => p.index === poseIndex);
  const feelSet = Boolean(move.feel && Object.keys(move.feel).length);

  const setPose = (i: number, next: PoseFile, local = false) => {
    commit({ ...move, poses: move.poses.map((p, k) => (k === i ? next : p)) }, local);
  };
  /** The joints a comment box covers at the frame on screen (a spot: the nearest one). */
  const jointsIn = (box: Box): string[] => {
    if (!rig || !built) return [];
    const at = built.rig.joints.map((j, i) => ({
      name: j.name,
      p: rig.origin(i) as FeedbackPt,
    }));
    if (box.w === 0 && box.h === 0) {
      const d = (p: FeedbackPt) => Math.hypot(p[0] - box.x, p[1] - box.y);
      const near = [...at].sort((a, b) => d(a.p) - d(b.p))[0];
      return near ? [near.name] : [];
    }
    return at
      .filter(
        ({ p }) => p[0] >= box.x && p[0] <= box.x + box.w && p[1] >= box.y && p[1] <= box.y + box.h,
      )
      .slice(0, 6)
      .map((j) => j.name);
  };
  const jumpTo = (f: number) => {
    setPlaying(false);
    time.current = f / fps;
    setFrame(Math.round(f));
  };
  /** The playhead to a frame, picking the pose there (or none), as a click on the ruler does. */
  const scrubTo = (t: number) => {
    jumpTo(t);
    const hit = move.poses.findIndex((p, i) => Math.abs((timedAt.get(i) ?? p.at) - t) < 0.5);
    setPoseIndex(hit >= 0 ? hit : null);
    setBeatIndex(null);
  };
  // Comment mode stops the move on a whole frame, so a comment is on one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when comment mode comes on
  useEffect(() => {
    if (commenting && active) jumpTo(Math.round(time.current * fps));
  }, [commenting]);
  // A comment drawn on the stage names the move, the frame and the joints under it.
  const commentOn = (api: { toRig: (x: number, y: number) => FeedbackPt }): Surface => ({
    label: `${id}'s move ${move.name}`,
    key: `move:${id}/${move.name}@${frame}`,
    resolve: (_box, local) => {
      const a = api.toRig(local.x, local.y);
      const b = api.toRig(local.x + local.w, local.y + local.h);
      const rigBox: Box = {
        x: Math.round(Math.min(a[0], b[0])),
        y: Math.round(Math.min(a[1], b[1])),
        w: Math.round(Math.abs(b[0] - a[0])),
        h: Math.round(Math.abs(b[1] - a[1])),
      };
      const joints = jointsIn(rigBox);
      const at = `frame ${frame}${fps ? ` (${(frame / fps).toFixed(2)} s)` : ""}`;
      const where =
        rigBox.w === 0 && rigBox.h === 0
          ? `spot at x ${rigBox.x}, y ${rigBox.y}`
          : `box x ${rigBox.x}–${rigBox.x + rigBox.w}, y ${rigBox.y}–${rigBox.y + rigBox.h}`;
      return {
        what: `${joints.length ? `${joints.slice(0, 2).join(", ")} at ` : ""}${at} of ${move.name}`,
        detail: [
          `The move \`move:${id}/${move.name}\` of \`character:${id}\`${total && fps ? `, ${total} frames at ${fps} fps` : ""}; frames count from 0.`,
          `Where: ${at}, ${where} in rig units (y up).`,
          joints.length ? `Joints there: ${joints.join(", ")}.` : "No joint under it.",
        ],
        refs: [`character:${id}`, `move:${id}/${move.name}`],
      };
    },
  });
  const selectPose = (i: number) => {
    setPoseIndex(i);
    setBeatIndex(null);
    jumpTo(timedAt.get(i) ?? move.poses[i]?.at ?? 0);
  };
  /** The pose before or after the playhead. */
  const stepPose = (dir: 1 | -1) => {
    const now = playing ? time.current * fps : frame;
    const hit =
      dir > 0
        ? order.find((o) => o.at > now + 0.5)
        : [...order].reverse().find((o) => o.at < now - 0.5);
    if (hit) selectPose(hit.i);
  };
  /**
   * The key before or after the playhead: a pose, or any joint's own key (imported moves keep
   * their motion as joint keys around a single pose). A pose is picked as well.
   */
  const stepKey = (dir: 1 | -1) => {
    const now = playing ? time.current * fps : frame;
    const frames = new Set<number>(order.map((o) => o.at));
    for (const f of keyed.values()) for (const k of f) frames.add(k);
    const sorted = [...frames].sort((a, b) => a - b);
    const at =
      dir > 0 ? sorted.find((f) => f > now + 0.5) : sorted.reverse().find((f) => f < now - 0.5);
    if (at === undefined) return;
    const pose = order.find((o) => Math.abs(o.at - at) < 0.5);
    if (pose) selectPose(pose.i);
    else jumpTo(at);
  };

  /** Writes a dragged handle into the selected pose as a goal. */
  const dragHandle = (name: string, p: Pt, local: boolean) => {
    if (!poser || !built || !solved || poseIndex === null || !pose) return;
    const h = poser.handle(name);
    if (!h) return;
    poser.apply(solved.state);
    const old = (pose[name] as Goal | undefined) ?? {};
    let goal: Goal;
    if (h.body) {
      const stance = poser.stance();
      poser.apply(stance);
      const [sx, sy] = poser.rig.origin(h.joint);
      const base = poser.rig.angle(h.joint);
      if (name === "hip") {
        goal = { ...old, x: Math.round(p[0] - sx), y: Math.round(p[1] - sy) };
      } else {
        poser.apply(solved.state);
        const [cx, cy] = poser.rig.origin(h.joint);
        const want = (Math.atan2(p[1] - cy, p[0] - cx) * 180) / Math.PI;
        goal = { ...old, turn: Math.round(wrapDeg(want - base)) };
        delete goal.rotate;
      }
    } else {
      const space = built.joint(
        old.in ?? kit.template?.handles.find((x) => x.name === name)?.in ?? "root",
      );
      const at = Math.max(space, 0);
      // The target in the pose's own space (its chest has already turned).
      const to = poser.toSpace(p, at);
      goal = { ...old, to, in: built.rig.joints[at]?.name ?? "root" };
    }
    setPose(poseIndex, { ...pose, [name]: goal }, local);
  };
  /** The picked part's own keys, and its values at the frame on screen. */
  const jointKeys = useMemo(
    () => (joint ? jointKeyFrames(move, joint) : new Set<number>()),
    [move, joint],
  );
  const jointNow = baked && built && joint ? jointValues(baked, built, joint, frame) : null;
  /** An Adjust drag: the move it began from and each joint's values then. */
  const adjusting = useRef<{
    base: MoveFile;
    start: Map<string, Record<KeyedChannel, number>>;
  } | null>(null);
  /** Keys each part at the frame on screen so it reads what it wants. */
  const editJoints = (edits: JointEdit[], local = false, merge?: string) => {
    if (!baked || !built || playing || !edits.length) return;
    // Adjust with keys picked: each dragged joint's change moves its picked keys, no key here.
    const pickedKeys = [...keySel].filter(isJointKey);
    if (toggles.includes("adjust") && pickedKeys.length) {
      if (!adjusting.current) adjusting.current = { base: move, start: new Map() };
      const a = adjusting.current;
      const by = new Map<string, Partial<Record<KeyedChannel, number>>>();
      for (const e of edits) {
        const s = a.start.get(e.joint) ?? valuesOf(e.joint);
        if (!s) continue;
        a.start.set(e.joint, s);
        const d: Partial<Record<KeyedChannel, number>> = {};
        for (const [ch, v] of Object.entries(e.want) as [KeyedChannel, number][]) {
          const diff = ch === "rotate" || ch.startsWith("shear") ? wrapDeg(v - s[ch]) : v - s[ch];
          if (Math.abs(diff) > 1e-9) d[ch] = diff;
        }
        by.set(e.joint, d);
      }
      commit(adjustKeys(a.base, pickedKeys, by), local, merge);
      if (!local) adjusting.current = null;
      return;
    }
    // Children stay put: the joints below get keys that hold them where they are.
    const all =
      jointView.edits.keepKids && rig ? [...edits, ...keepChildren(rig, edits, valuesOf)] : edits;
    let next = move;
    for (const e of all) next = keyJoint(next, baked, built, e.joint, frame, e.want);
    commit(next, local, merge);
  };
  // While playing, the frame the playhead is on (a press on the stage pauses there).
  const valuesOf = (name: string) =>
    baked && built
      ? jointValues(baked, built, name, playing ? Math.round(time.current * fps) : frame)
      : null;
  /** The channels the tool on the stage changes (all of them for Pose and Pan). */
  const toolChannels: readonly KeyedChannel[] =
    tool === "rotate" || tool === "move" || tool === "scale" || tool === "shear"
      ? TOOL_CHANNELS[tool]
      : KEYED_CHANNELS;
  /** The lead part's own key on those channels: at this frame, elsewhere, or none. */
  const leadKey = joint ? keyState(move, joint, frame, toolChannels) : "none";
  /** Key the picked parts as they are now, on the tool's channels (K); keyed here: unkey. */
  const keyPicked = () => {
    if (leadKey === "here") {
      const ids = picked.flatMap((n) =>
        ownKeys(move, n)
          .filter((k) => k.frame === Math.round(frame) && toolChannels.includes(k.ch))
          .map((k) => k.id),
      );
      commit(deleteKeys(move, ids));
      return;
    }
    // The tool's channels, and every other one the part has moved from its rest pose.
    const rest = poser?.stance().local;
    editJoints(
      picked.flatMap((n) => {
        const v = valuesOf(n);
        const j = built?.joint(n) ?? -1;
        if (!v) return [];
        const chans = new Set<KeyedChannel>(toolChannels);
        if (rest && j >= 0) {
          const at = (c: number) => rest[j * CHANNELS + c] ?? 0;
          const restValues = {
            rotate: at(CH.rotate),
            x: at(CH.x),
            y: at(CH.y),
            scaleX: at(CH.scaleX),
            scaleY: at(CH.scaleY),
            shearX: at(CH.shearX),
            shearY: at(CH.shearY),
          };
          for (const c of changedChannels(v, restValues)) chans.add(c);
        }
        return [
          {
            joint: n,
            want: Object.fromEntries([...chans].map((c) => [c, v[c]])),
          },
        ];
      }),
    );
  };
  /** Copied keys at the playhead; one joint's keys land on the picked parts when it isn't one. */
  const pasteClip = () => {
    if (!clip?.picks) return;
    const from = [...new Set(clip.picks.keys.map((k) => k.joint))];
    const [only] = from;
    const byBody = (a: string, b: string) =>
      (jointOrder.get(a) ?? 1e9) - (jointOrder.get(b) ?? 1e9) || a.localeCompare(b);
    // One joint's keys go onto every picked part; several go onto as many others, in body order.
    const onto =
      from.length === 1 && only && picked.length && !picked.includes(only)
        ? picked
        : from.length > 1 && picked.length === from.length && picked.some((p) => !from.includes(p))
          ? (() => {
              const to = [...picked].sort(byBody);
              return new Map(from.sort(byBody).map((j, i) => [j, to[i] ?? j]));
            })()
          : undefined;
    const pasted = pastePicked(move, clip.picks, frame, onto);
    commit(pasted.move);
    setKeySel(new Set(pasted.ids));
  };
  /** Mod+A, as in Spine: every key in the picked key's row, then every key on the timeline. */
  const selectAll = () => {
    const poseIds = move.poses.map((_, i) => poseId(i));
    const trackOf = [
      poseIds,
      ...rows.map((r) => r.keys.map((k) => k.id)),
      ...layerSheet.map((r) => r.keys.map((k) => k.id)),
    ];
    const all = trackOf.flat();
    const [lead] = keySel;
    const track = lead ? trackOf.find((t) => t.includes(lead)) : undefined;
    setKeySel(new Set(track && !track.every((id) => keySel.has(id)) ? track : all));
  };
  const selectKeys = (ids: string[], mode: "replace" | "add" | "toggle") =>
    setKeySel((old) => {
      if (mode === "replace") return new Set(ids);
      const next = new Set(old);
      for (const id of ids) {
        if (mode === "toggle" && next.has(id)) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  /** A drag on keys: each step is worked out from where it began; the last is the undo step. */
  const dragKeys = (
    ids: string[],
    done: boolean,
    edit: (base: MoveFile, ids: KeyId[]) => { move: MoveFile; ids: KeyId[] },
  ) => {
    if (!slide.current) slide.current = { base: move, ids };
    const r = edit(slide.current.base, slide.current.ids);
    commit(r.move, !done);
    if (done) {
      slide.current = null;
      setKeySel(new Set(r.ids));
    }
  };
  /** Offset drags on the same keys: worked out again from the move before the first. */
  const offsetBase = useRef<{
    base: MoveFile;
    ids: KeyId[];
    by: number;
    after: MoveFile;
  } | null>(null);
  const moveKeys = (ids: string[], by: number, done: boolean, mode: SlideMode) => {
    // A plain drag follows the toolbar's Shift or Offset; Alt and Mod+Alt do so without them.
    const plain = !mode.later && !mode.wrap && !mode.copy;
    if (mode.wrap || (plain && toggles.includes("offset"))) {
      const was = offsetBase.current;
      const same =
        was && was.after === move && [...ids].sort().join() === [...was.ids].sort().join();
      const o = same ? was : { base: move, ids, by: 0, after: move };
      const range = loopRange ?? {
        from: 0,
        to: Math.max(1, Math.round(total)),
      };
      const r = offsetKeys(o.base, o.ids, o.by + by, range);
      commit(r.move, !done);
      if (!done) return;
      offsetBase.current = {
        base: o.base,
        ids: r.ids,
        by: o.by + by,
        after: r.move,
      };
      setKeySel(new Set(r.ids));
      if (r.uneven.length)
        toast(
          `Start and end differ on ${r.uneven.map(partName).join(", ")}: Offset needs a loop that matches`,
        );
      return;
    }
    dragKeys(ids, done, (base, from) =>
      slidePicked(base, from, by, {
        later: Boolean(mode.later) || (plain && toggles.includes("shift")),
        copy: Boolean(mode.copy),
      }),
    );
  };
  const stretchKeys = (ids: string[], pivot: number, factor: number, done: boolean) =>
    dragKeys(ids, done, (base, from) => scaleKeys(base, from, pivot, factor));
  const dropKeys = (ids: string[]) => {
    commit(deletePicked(move, ids));
    // Pose numbers shift when poses go: nothing stays picked then.
    if (ids.some((id) => poseOf(id) !== null)) {
      setKeySel(new Set());
      setPoseIndex(0);
    } else setKeySel((old) => new Set([...old].filter((id) => !ids.includes(id))));
  };
  const kindKeys = (kind: KeyKind) => commit(setKeyKind(move, keySel, kind));
  /** The picked keys copied (the toolbar's Paste wakes up). */
  const [, setCopied] = useState(0);
  const copyPick = () => {
    clip = { picks: copyPicked(move, keySel) };
    setCopied((n) => n + 1);
  };
  const cutKeys = () => {
    copyPick();
    dropKeys([...keySel]);
  };
  const presetKeys = (preset: EasePreset) => commit(easeKeys(move, keySel, preset));

  const keyMenu: (MenuItem | "separator")[] = [
    {
      label: "Smooth",
      onSelect: () => kindKeys("smooth"),
      disabled: !keySel.size,
    },
    {
      label: "Straight",
      onSelect: () => kindKeys("linear"),
      disabled: !keySel.size,
    },
    { label: "Hold", onSelect: () => kindKeys("step"), disabled: !keySel.size },
    "separator",
    {
      label: "Ease in (slow start)",
      onSelect: () => presetKeys("easeIn"),
      disabled: !keySel.size,
    },
    {
      label: "Ease out (slow end)",
      onSelect: () => presetKeys("easeOut"),
      disabled: !keySel.size,
    },
    {
      label: "Flat",
      onSelect: () => presetKeys("flat"),
      disabled: !keySel.size,
    },
    {
      label: "Bounce",
      onSelect: () => presetKeys("bounce"),
      disabled: !keySel.size,
    },
    "separator",
    {
      label: "Copy",
      shortcut: "Mod+C",
      icon: Copy,
      disabled: !keySel.size,
      onSelect: copyPick,
    },
    {
      label: "Cut",
      shortcut: "Mod+X",
      icon: Scissors,
      disabled: !keySel.size,
      onSelect: cutKeys,
    },
    {
      label: "Paste at playhead",
      shortcut: "Mod+V",
      disabled: !clip?.picks,
      onSelect: pasteClip,
    },
    "separator",
    {
      label: "Delete",
      icon: Trash2,
      danger: true,
      shortcut: "⌫",
      disabled: !keySel.size,
      onSelect: () => dropKeys([...keySel]),
    },
    ...(move.kind === "loop"
      ? (["separator", { label: "Shift loop by…", onSelect: () => setShifting(true) }] as const)
      : []),
  ];
  const togglePin = (name: string) => {
    if (!pose || poseIndex === null) return;
    const g = (pose[name] as Goal | undefined) ?? {};
    setPose(poseIndex, {
      ...pose,
      [name]: { ...g, pin: !solved?.state.pins.has(name) },
    });
  };

  function addPose(at: number) {
    if (!baked || !poser) return;
    const exists = move.poses.findIndex((p) => Math.round(p.at) === at);
    if (exists >= 0) {
      selectPose(exists);
      return;
    }
    // A new pose copies the in-between at that frame as joint angles (a breakdown).
    const local = baked.locals[Math.min(baked.locals.length - 1, Math.max(0, at))];
    const next: PoseFile = { at, role: "breakdown", spacing: "smooth" };
    if (local && kit.template) {
      const stance = poser.stance().local;
      for (const ch of kit.template.chains.flat()) {
        const j = built?.joint(ch) ?? -1;
        if (j < 0) continue;
        const d = wrapDeg((local[j * 7 + 2] ?? 0) - (stance[j * 7 + 2] ?? 0));
        if (Math.abs(d) > 0.5) next[ch] = { rotate: Math.round(d) };
      }
    }
    const poses = [...move.poses, next];
    commit({ ...move, poses });
    setPoseIndex(poses.length - 1);
    setBeatIndex(null);
    jumpTo(at);
  }
  function addEffect(at: number) {
    const beats = [...(move.beats ?? []), { at, signal: "hit" }];
    commit({ ...move, beats });
    setBeatIndex(beats.length - 1);
    setPoseIndex(null);
  }

  const handles = poser?.handles ?? [];
  const lookOptions = (handle: string) => {
    const h = poser?.handle(handle);
    if (!h || !rig) return [];
    const names = new Set<string>();
    rig.data.pieces.forEach((p, i) => {
      if (p.joint !== h.joint) return;
      for (const n of rig.data.outfits[0]?.looks.get(i)?.keys() ?? [])
        if (n !== p.name) names.add(n);
    });
    return [...names];
  };

  const fixed = useMemo(() => fixedFrames(move, timedAt), [move, timedAt]);
  const own = useMemo(() => {
    const m = new Map<string, ReturnType<typeof ownKeys>>();
    for (const j of Object.keys(move.curves ?? {})) {
      const keys = ownKeys(move, j);
      if (keys.length) m.set(j, keys);
    }
    return m;
  }, [move]);
  /** Every frame each joint changes at: its poses, layers and own keys. */
  const keyed = useMemo(() => {
    const m = new Map<string, Set<number>>();
    for (const [j, f] of fixed) m.set(j, new Set(f));
    for (const [j, keys] of own) {
      const set = m.get(j) ?? new Set<number>();
      for (const k of keys) set.add(k.frame);
      m.set(j, set);
    }
    return m;
  }, [fixed, own]);
  const keyedNames = useMemo(() => new Set(keyed.keys()), [keyed]);
  holds.current = useMemo(() => {
    const all = new Set<number>([0]);
    for (const p of baked?.poses ?? []) all.add(Math.round(p.at));
    for (const keys of own.values()) for (const k of keys) all.add(k.frame);
    return [...all].sort((a, b) => a - b);
  }, [baked, own]);
  const jointOrder = useMemo(
    () => new Map((kit.body?.joints ?? []).map((j, i) => [j.name, i])),
    [kit.body?.joints],
  );
  const file = characterPath(id, `moves/${entry.name}.move.json`);
  /** A joint as it drags into Ask Daichi: its own keys in this move, else its place in the body. */
  const jointRef = useCallback(
    (n: string) => {
      if (own.has(n)) return spotRef(file, `/curves/${n}`);
      const at = jointOrder.get(n);
      return at === undefined
        ? undefined
        : spotRef(characterPath(id, "body.json"), `/joints/${at}`);
    },
    [own, jointOrder, file, id],
  );
  /** Whether the timeline's filter shows a kind of row or key. */
  const shows = useCallback(
    (k: SheetFilter) => {
      if (!sheetFilter || sheetFilter.includes(k)) return true;
      if (!sheetFilter.includes("tool")) return false;
      const t = TOOL_FILTER[tool];
      return t ? t === k : JOINT_FILTERS.includes(k);
    },
    [sheetFilter, tool],
  );
  /** The timeline's layer rows: pictures and colours keyed per piece, then the draw order. */
  const layerList = useMemo(() => layerRows(move), [move]);
  const layerSheet = useMemo<SheetLayerRow[]>(
    () =>
      layerList.map((r) => {
        const kind = r.keys[0]?.kind;
        const b = kit.body;
        const joint =
          kind === "follow"
            ? b?.follows?.find((f) => f.name === r.piece)?.joints[0]
            : kind === "path"
              ? b?.paths?.find((x) => x.name === r.piece)?.joints[0]
              : b?.pieces.find((p) => p.name === r.piece)?.joint;
        return {
          id: r.id,
          joint,
          label:
            kind === "follow"
              ? `Follow · ${r.piece}`
              : kind === "path"
                ? `Path · ${r.piece}`
                : kind === "bend"
                  ? `Bend · ${partName(r.piece)}`
                  : r.piece
                    ? partName(r.piece)
                    : "Draw order",
          keys: r.keys.map(({ kind, at, frame, label }) => ({
            id: layerId({ kind, piece: r.piece, at }),
            kind,
            at,
            frame,
            label,
          })),
        };
      }),
    [layerList, kit.body],
  );
  /** The layer rows the filter shows. */
  const shownLayers = useMemo(
    () =>
      layerSheet.filter((r) => {
        const kind = r.keys[0]?.kind;
        return !kind || shows(kind === "path" ? "follow" : kind);
      }),
    [layerSheet, shows],
  );
  const allJoints = JOINT_FILTERS.every(shows);
  const rows = useMemo<SheetRow[]>(
    () =>
      [
        ...keyed.entries(),
        // A joint keyed only through its pictures still gets a row, for them to sit under.
        ...shownLayers.flatMap((l) =>
          l.joint && !keyed.has(l.joint) ? [[l.joint, new Set<number>()] as const] : [],
        ),
      ]
        .filter(
          ([n], i, all) =>
            all.findIndex(([m]) => m === n) === i &&
            (allJoints ||
              (own.get(n) ?? []).some((k) => shows(CHANNEL_FILTER[k.ch])) ||
              shownLayers.some((l) => l.joint === n)),
        )
        .sort(
          ([a], [b]) =>
            (jointOrder.get(a) ?? 1e9) - (jointOrder.get(b) ?? 1e9) || a.localeCompare(b),
        )
        .map(([n]) => ({
          id: n,
          label: partName(n),
          drag: jointRef(n),
          fixed: [...(fixed.get(n) ?? [])].sort((a, b) => a - b),
          keys: (own.get(n) ?? [])
            .filter((k) => shows(CHANNEL_FILTER[k.ch]))
            .map((k) => ({
              id: k.id,
              frame: k.frame,
              ch: k.ch,
              hold: k.kind === "step",
            })),
        })),
    [keyed, fixed, own, shows, allJoints, jointOrder, jointRef, shownLayers],
  );

  /** The curve view's lines: each keyed channel of the picked parts (or the picked row). */
  const curveChannels = useMemo<GraphChannel[]>(() => {
    if (sheet !== "curves") return [];
    const names = picked.length ? picked : [];
    return names.flatMap((n) =>
      CHANNEL_WORDS.filter(([ch]) => move.curves?.[n]?.[ch]?.length).map(([ch, word]) => {
        const u = unit(ch);
        const c = channelCurve(move, n, ch);
        return {
          id: `${n}|${ch}`,
          joint: n,
          ch,
          label: `${partName(n)} · ${word}`,
          keys: c.keys.map((k) => ({
            ...k,
            value: k.value * u,
            in: k.in * u,
            out: k.out * u,
          })),
          line: c.line.map(([f, v]): [number, number] => [f, v * u]),
        };
      }),
    );
  }, [sheet, picked, move]);
  const pieceNames = useMemo(() => rig?.data.pieces.map((p) => p.name) ?? [], [rig]);
  /** The game's sounds, for sound beats' waves on the timeline. */
  const sounds = useSounds();
  /**
   * Key shown (Spine's ⌘⇧L): every row shown gets a key here holding what it plays now, so the
   * pose stays: a joint on the channels it is keyed on (in Curves, the lines shown), a layer on
   * its own kind. One undo step.
   */
  const keyShown = () => {
    if (!baked || !built || playing) return;
    const want = new Map<string, Set<KeyedChannel>>();
    const add = (joint: string, ch: KeyedChannel) =>
      want.set(joint, (want.get(joint) ?? new Set()).add(ch));
    if (sheet === "curves") {
      for (const c of curveChannels) if (!hiddenCurves.has(c.id)) add(c.joint, c.ch);
    } else for (const r of rows) for (const k of r.keys) add(r.id, k.ch);
    let next = move;
    for (const [joint, chans] of want) {
      const v = jointValues(baked, built, joint, frame);
      if (v)
        next = keyJoint(
          next,
          baked,
          built,
          joint,
          frame,
          Object.fromEntries([...chans].map((c) => [c, v[c]])),
        );
    }
    if (sheet === "keys")
      for (const r of layerList) {
        const kind = r.keys[0]?.kind;
        if (!kind || !shownLayers.some((x) => x.id === r.id)) continue;
        if (kind === "color") next = keyColor(next, r.piece, frame, colorAt(next, r.piece, frame));
        else if (kind === "look") {
          const look = lookAt(next, r.piece, frame);
          if (look !== undefined) next = keyLook(next, r.piece, frame, look);
        } else if (kind === "follow" || kind === "path") {
          const field = kind === "follow" ? "follows" : "paths";
          const v = amountAt(next, field, r.piece, frame);
          if (v !== undefined) next = keyAmount(next, field, r.piece, frame, v);
        } else if (kind === "bend") {
          const v = bendAt(next, r.piece, frame);
          if (v) next = keyBend(next, r.piece, frame, v);
        }
      }
    if (next !== move) commit(next);
  };
  /** Picks layers (their joints are let go). */
  const pickPieces = (names: string[]) => {
    setPieces(names);
    if (names.length) setPicked([]);
  };
  /** A layer row picked: its piece, or for a follow or path the first joint it moves. */
  const pickLayer = (row: string) => {
    const r = layerList.find((x) => x.id === row);
    const piece = r?.piece ?? row;
    const kind = r?.keys[0]?.kind;
    if (kind === "follow" || kind === "path") {
      // The joints it moves, so its amount shows in the inspector.
      const b = kit.body;
      const moved =
        kind === "follow"
          ? b?.follows?.find((f) => f.name === piece)?.joints[0]
          : b?.paths?.find((x) => x.name === piece)?.joints[0];
      if (moved) setPicked([moved]);
    } else if (piece) pickPieces([piece]);
  };
  /** The layer rows whose piece is picked. */
  const pickedLayers = useMemo(
    () =>
      new Set(
        layerList
          .filter(
            (r) =>
              r.piece &&
              !r.id.startsWith("follow:") &&
              !r.id.startsWith("path:") &&
              pieces.includes(r.piece),
          )
          .map((r) => r.id),
      ),
    [layerList, pieces],
  );
  /** The picked layers nearer the front or back, keeping their order among themselves. */
  const stepOrder = (step: 1 | -1 | "front" | "back") => {
    const now = orderAt(move, pieceNames, frame);
    const fromBack = step === "front" || step === -1;
    const each = [...pieces].sort((a, b) =>
      fromBack ? now.indexOf(a) - now.indexOf(b) : now.indexOf(b) - now.indexOf(a),
    );
    if (each.length) commit(each.reduce((m, p) => keyOrder(m, pieceNames, p, frame, step), move));
  };
  /** Each picked layer's colour here, with its own colour or fade where only the other changes. */
  const colorPieces = (change: { rgb?: string; alpha?: number }, local: boolean) => {
    // Adjust with colour keys picked: the same change on each of them, no key here.
    const keys = [...keySel].flatMap((id) => {
      const k = layerOf(id);
      return k?.kind === "color" ? [k] : [];
    });
    if (toggles.includes("adjust") && keys.length) {
      if (!adjusting.current) adjusting.current = { base: move, start: new Map() };
      const base = adjusting.current.base;
      commit(
        pieces.reduce((m, p) => {
          const old = colorAt(base, p, frame);
          const now = withAlpha(change.rgb ?? old, change.alpha ?? alphaOf(old));
          const a = hexColor(old);
          const by = hexColor(now).map((v, i) => v - (a[i] ?? 0));
          const at = keys.filter((k) => k.piece === p).map((k) => k.at);
          return adjustColorKeys(m, p, at, by);
        }, base),
        local,
      );
      if (!local) adjusting.current = null;
      return;
    }
    commit(
      pieces.reduce((m, p) => {
        const old = colorAt(m, p, frame);
        return keyColor(m, p, frame, withAlpha(change.rgb ?? old, change.alpha ?? alphaOf(old)));
      }, move),
      local,
    );
  };
  /** Each picked layer that has this picture shows it here (null: hidden). */
  const lookPieces = (look: string | null) =>
    commit(
      pieces.reduce(
        (m, p) =>
          look === null || (rig && pieceLooks(rig, p).includes(look))
            ? keyLook(m, p, frame, look)
            : m,
        move,
      ),
    );
  const unkeyPieces = () => commit(pieces.reduce((m, p) => unkeyLayer(m, p, frame), move));
  /** Lean: where the picked in-between sits between the poses around it. */
  const leanBase = useRef<{ before: Float64Array; after: Float64Array } | null>(null);
  const around = (() => {
    if (!baked || !solved || roleOf(pose ?? { at: 0 }) !== "breakdown") return null;
    const i = baked.poses.findIndex((p) => p.index === poseIndex);
    const before = baked.poses[i - 1];
    const after = baked.poses[i + 1];
    return before && after ? { before: before.state.local, after: after.state.local } : null;
  })();
  // While dragging, measured against the poses either side as the drag began.
  const leanFrom = leanBase.current ?? around;
  const lean =
    around && leanFrom && solved && built
      ? leanOf(solved.state.local, leanFrom.before, leanFrom.after, built.rig.joints.length)
      : null;
  const setLean = (t: number, local: boolean) => {
    if (!around || !pose || poseIndex === null || !poser || !built) return;
    // The poses either side as the drag began (the one after builds on this one).
    leanBase.current ??= { before: around.before, after: around.after };
    const { before, after } = leanBase.current;
    const names = built.rig.joints.map((j) => j.name);
    setPose(poseIndex, leanPose(pose, names, poser.stance().local, before, after, t), local);
    if (!local) leanBase.current = null;
  };
  /** Rename or copy the open move (the unsaved draft goes with it). */
  const [naming, setNaming] = useState<"rename" | "copy" | null>(null);
  const takenMoves = (kit.anim?.moves ?? []).map((m) => m.name);
  const renameMove = async (typed: string, copy: boolean) => {
    if (!project) return;
    const name = moveName(
      typed,
      takenMoves.filter((n) => copy || n !== move.name),
    );
    if (!copy && name === move.name) return;
    await rpc("anim.move.save", {
      project,
      id,
      name,
      data: { ...move, name } as never,
      ...(copy ? {} : { previous: entry.name }),
    });
    if (!copy) dropDraft(`${project}/${id}/move/${entry.name}`);
    navigate("characters", [id, "moves", name]);
  };

  const beat = beatIndex !== null ? move.beats?.[beatIndex] : undefined;
  const posNumber = order.findIndex((o) => o.i === poseIndex);
  const nextPose = posNumber >= 0 ? order[posNumber + 1] : undefined;
  const notes = poseIndex !== null ? (baked?.notes.get(poseIndex) ?? []) : [];

  const stage = rig ? (
    <RigStage
      rig={rig}
      resolve={kit.resolve}
      pageSource={kit.pageSource}
      panning={tool === "pan"}
      silhouette={silhouette}
      art={jointView.shows("pictures")}
      xray={xray}
      live={playing}
      fitKey={`${id}:${fit}`}
      bounds={
        focus
          ? focus.box
          : built
            ? {
                x: -built.height * 0.7,
                y: -built.height * 0.1,
                width: built.height * 1.4,
                height: built.height * 1.25,
              }
            : null
      }
      tick={(dt) => {
        if (!baked) return;
        const length = baked.clip.length;
        rig.dangleWeight = baked.dangleWeight;
        if (playing && thenBaked && !still) {
          // Mix preview: this move, then into the next one, on the game's player; then again.
          const after = Math.max(thenBaked.clip.length, 1.5);
          if (!mixing.current || mixing.current.t > length + after) {
            const player = new RigPlayer(rig);
            player.playClip(baked.clip, { loop: false, mix: 0 });
            player.queueClip(thenBaked.clip, { mix: mixTime, loop: true });
            mixing.current = { player, t: 0 };
          }
          const m = mixing.current;
          m.t += dt * speed;
          m.player.advance(dt * speed);
          m.player.apply();
          time.current = Math.min(m.t, length);
          rig.update(dt, "step");
          return;
        }
        if (playing) {
          time.current += dt * speed;
          const lo = loopRange ? loopRange.from / fps : 0;
          // Never past the move's end: no playing on into the empty frames after it.
          const hi = loopRange
            ? Math.min(length, Math.max(loopRange.to / fps, lo + 1 / fps))
            : length;
          if (loopRange && time.current > hi) time.current = lo;
          else if (time.current > length) {
            if (loop) time.current %= Math.max(1e-6, length);
            else {
              time.current = length;
              setPlaying(false);
              setFrame(Math.round(length * fps));
            }
          }
        }
        // Stepped: playback holds each pose and key until the next.
        let t = Math.min(time.current, length);
        if (playing && stepped) {
          const f = t * fps;
          const at = holds.current.filter((h) => h <= f + 1e-6).pop();
          t = (at ?? 0) / fps;
        }
        rig.pose();
        if (!still) applyClip(rig, baked.clip, t);
        rig.update(dt, playing ? "step" : "hold");
      }}
      layers={() => {
        if (!onion || playing || !baked || !ghost) return [];
        const g = ghostOpts;
        // Each ghost's frame and how many steps it is from now (before is negative).
        const at: { f: number; k: number }[] = [];
        if (g.mode === "poses") {
          const sorted = baked.poses.map((p) => p.at).sort((a, b) => a - b);
          sorted
            .filter((t) => t < frame - 0.5)
            .reverse()
            .slice(0, g.before)
            .forEach((f, i) => {
              at.push({ f, k: -(i + 1) });
            });
          sorted
            .filter((t) => t > frame + 0.5)
            .slice(0, g.after)
            .forEach((f, i) => {
              at.push({ f, k: i + 1 });
            });
        } else {
          for (let i = 1; i <= g.before; i++)
            if (frame - i * g.every >= 0) at.push({ f: frame - i * g.every, k: -i });
          for (let i = 1; i <= g.after; i++)
            if (frame + i * g.every <= total) at.push({ f: frame + i * g.every, k: i });
        }
        // Only the picked parts (and what hangs from them), when asked.
        const shown =
          g.picked && picked.length
            ? new Set(
                picked
                  .flatMap((n) => subtree(kit.body?.joints ?? [], n))
                  .map((n) => built?.joint(n) ?? -1),
              )
            : null;
        const roots = ghost.data.joints.flatMap((j, i) => (j.parent < 0 ? [i] : []));
        const out = [];
        // Farthest first, so the nearest ghost draws on top.
        for (const { f, k } of at.sort((a, b) => Math.abs(b.k) - Math.abs(a.k))) {
          const n = k < 0 ? g.before : g.after;
          const [r, gr, b] = hexColor(k < 0 ? g.colors[0] : g.colors[1]);
          const alpha = 0.3 * (1 - (Math.abs(k) - 1) / (n + 1));
          ghost.pose();
          applyClip(ghost, baked.clip, f / fps);
          for (const j of roots) {
            ghost.local[j * CHANNELS + CH.x] =
              (ghost.local[j * CHANNELS + CH.x] ?? 0) + k * g.slide[0];
            ghost.local[j * CHANNELS + CH.y] =
              (ghost.local[j * CHANNELS + CH.y] ?? 0) + k * g.slide[1];
          }
          ghost.update(0, "off");
          out.push({
            list: drawList(ghost, kit.resolve, {
              tint: [r, gr, b, alpha],
              ...(shown
                ? {
                    skip: (p: number) => !shown.has(ghost.data.pieces[p]?.joint ?? -1),
                  }
                : {}),
            }),
          });
        }
        return out;
      }}
      liveOverlay={!playing}
      overlay={(api) => (
        // A press on the character while playing pauses on that frame, so the same drag edits it.
        <div
          onPointerDownCapture={(e) => {
            if (!playing || tool === "pan" || e.button !== 0 || e.altKey) return;
            mixing.current = null;
            jumpTo(Math.round(time.current * fps));
          }}
        >
          {rig && jointView.shows("others") ? <OthersOnStage rig={rig} api={api} /> : null}
          <MoveOverlay
            api={api}
            rig={rig}
            baked={baked}
            arcs={arcs}
            editing={tool === "pose" && !playing && (editing || autoKey)}
            grabLive={tool === "pose" && playing}
            onGrab={() => {
              if (editing) return true;
              // Pressed while playing: the pose on the frame it paused on, if there is one.
              const at = Math.round(playing ? time.current * fps : frame);
              const here = order.find((o) => Math.round(o.at) === at);
              if (here) selectPose(here.i);
              // Auto-key: a drag between poses makes a pose at this frame, then poses it.
              else if (autoKey) addPose(at);
              else return false;
              return true;
            }}
            handles={handles.map((h) => ({
              name: h.name,
              joint: h.joint,
              tip: h.tip,
              body: h.body,
            }))}
            pinned={(name) => Boolean(solved?.state.pins.has(name))}
            named={(name) => Boolean(pose?.[name])}
            onDrag={dragHandle}
            onTogglePin={togglePin}
          />
          {tool === "bend" && built && !commenting ? (
            // Kept while playing (unseen: it does not follow the motion) to catch the press.
            <div className={playing ? "opacity-0" : undefined}>
              <BendGizmo
                api={api}
                rig={rig}
                built={built}
                resolve={kit.resolve}
                piece={piece}
                offsets={() =>
                  (piece &&
                    bendAt(move, piece, playing ? Math.round(time.current * fps) : frame)) ||
                  []
                }
                radius={bendSize}
                onPick={(name) => pickPieces(name ? [name] : [])}
                onBend={(offsets, local) =>
                  piece && commit(keyBend(move, piece, frame, offsets), local)
                }
              />
            </div>
          ) : null}
          {tool !== "pose" && tool !== "pan" && tool !== "bend" && !commenting ? (
            // Kept while playing (unseen: it does not follow the motion) to catch the press.
            <div className={playing ? "opacity-0" : undefined}>
              <JointGizmo
                api={api}
                rig={rig}
                resolve={kit.resolve}
                tool={tool}
                axes={axes}
                bones={bones}
                selected={picked}
                valuesOf={valuesOf}
                onPick={setPicked}
                onEdit={editJoints}
                hidden={jointView.hidden}
                locked={jointView.locked}
                pickBones={jointView.picks("bones")}
                pickPictures={jointView.picks("pictures")}
                names={jointView.names}
              />
            </div>
          ) : null}
          {playing ? null : <Commentable surface={commentOn(api)} />}
        </div>
      )}
    />
  ) : null;

  const views = [
    ["Ghosts", "Faint copies of the frames before and after", onion, setOnion],
    ["Trails", "The paths the hands and feet travel", arcs, setArcs],
    ["Joints", "See the joints through the art", xray, setXray],
    ["Silhouette", "The character as one flat shape, to read the pose", silhouette, setSilhouette],
    [
      "Build pose",
      "The character as Build made it, without this move: to match the first and last frames to it",
      still,
      setStill,
    ],
  ] as const;
  // A picked joint or layer leads; the pose at the playhead shows when nothing is picked.
  const heading = beat
    ? `Beat · ${EFFECT_WORDS[effectKind(beat)].label}`
    : joint
      ? `Joint · ${partName(joint)}`
      : piece
        ? `Layer · ${partName(piece)}${pieces.length > 1 ? ` +${pieces.length - 1}` : ""}`
        : pose
          ? `Pose · frame ${pad2(timedAt.get(poseIndex ?? -1) ?? pose.at)}`
          : null;
  const showing = heading ? tab : "move";
  const duplicatePose = () => {
    if (!pose) return;
    const at = Math.min(move.length, Math.round(pose.at) + 4);
    const poses = [...move.poses, { ...pose, at }];
    commit({ ...move, poses });
    setPoseIndex(poses.length - 1);
    jumpTo(at);
  };
  const deletePose = async () => {
    if (poseIndex === null || poseIndex === 0) return;
    if (!(await confirmDelete({ title: `Delete pose ${posNumber + 1}?` }))) return;
    commit({ ...move, poses: move.poses.filter((_, k) => k !== poseIndex) });
    setPoseIndex(0);
  };
  const more: (MenuItem | "separator")[] =
    showing === "move"
      ? [
          {
            label: "Rename move…",
            icon: Pencil,
            onSelect: () => setNaming("rename"),
          },
          {
            label: "Duplicate move…",
            icon: Copy,
            onSelect: () => setNaming("copy"),
          },
          {
            label: "Clean up keys",
            icon: Sparkles,
            onSelect: () => {
              const r = cleanKeys(move);
              if (!r.removed) {
                toast("Every key changes something: nothing to clean up");
                return;
              }
              commit(r.move);
              setKeySel(new Set());
              toast(
                `Removed ${r.removed === 1 ? "1 key" : `${r.removed} keys`} that changed nothing`,
              );
            },
          },
          "separator",
          {
            label: "Delete move",
            icon: Trash2,
            danger: true,
            onSelect: () => setDeleting(true),
          },
        ]
      : pose && !beat
        ? [
            { label: "Duplicate pose", icon: Copy, onSelect: duplicatePose },
            {
              label: "Mirror pose",
              icon: FlipHorizontal,
              onSelect: () => poseIndex !== null && setPose(poseIndex, mirrorPose(pose)),
            },
            ...(poseIndex === 0
              ? []
              : [
                  "separator" as const,
                  {
                    label: "Delete pose",
                    icon: Trash2,
                    danger: true,
                    onSelect: () => void deletePose(),
                  },
                ]),
          ]
        : [];

  const transport = (
    <>
      <span className="flex items-center gap-0.5 rounded-[var(--radius-control)] bg-surface-2 p-0.5">
        <IconButton
          size="sm"
          icon={SkipEndIcon}
          className="-scale-x-100"
          label="Go to start"
          shortcut="Home"
          onClick={() => scrubTo(0)}
        />
        <IconButton size="sm" icon={StepBack} label="Previous key" onClick={() => stepKey(-1)} />
        <IconButton
          size="sm"
          icon={playing ? Pause : Play}
          label={playing ? "Pause" : "Play"}
          shortcut="Space"
          className="text-accent hover:text-accent"
          active={playing}
          onClick={togglePlay}
        />
        <IconButton size="sm" icon={StepForward} label="Next key" onClick={() => stepKey(1)} />
        <IconButton
          size="sm"
          icon={SkipEndIcon}
          label="Go to end"
          shortcut="End"
          onClick={() => scrubTo(total)}
        />
        <IconButton
          size="sm"
          icon={RefreshIcon}
          label={
            loopRange
              ? `Looping frames ${loopRange.from}–${loopRange.to}`
              : loop
                ? "Looping"
                : "Loop"
          }
          active={loop || Boolean(loopRange)}
          onClick={() => {
            if (loopRange) setLoopRange(null);
            else setLoop(!loop);
          }}
        />
        <Playback
          speed={speed}
          stepped={stepped}
          then={then}
          moves={takenMoves.filter((n) => n !== move.name)}
          onSpeed={(v) => useStageViews.setState({ speed: v })}
          onStepped={(v) => useStageViews.setState({ stepped: v })}
          onThen={(n) => {
            mixing.current = null;
            setThen(n);
          }}
        />
      </span>
      <span className="flex items-center font-mono text-xs whitespace-nowrap text-faint tabular-nums">
        <FrameField read={liveFrame} on={playing} frame={frame} total={total} onJump={scrubTo} />
        &nbsp;/ {pad2(total)} · {fps} fps
      </span>
      {outfits.length ? <OutfitPicker outfits={outfits} worn={worn} onWear={setWorn} /> : null}
    </>
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      {panels.left
        ? side({
            picked,
            onPick: setPicked,
            keyed: keyedNames,
            pieces,
            onPickPieces: pickPieces,
          })
        : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            {active ? <CharacterBar center={transport} /> : null}
            <section className="relative min-h-[200px] min-w-0 flex-1 bg-bg-2">
              {stage}
              <FloatBar className="top-3 left-3">
                {TOOLS.map((t) =>
                  t.icon ? (
                    <IconButton
                      key={t.value}
                      icon={t.icon}
                      label={t.label}
                      shortcut={t.key}
                      active={tool === t.value}
                      onClick={() => setTool(t.value)}
                    />
                  ) : null,
                )}
                <FloatDivider />
                <Button
                  size="sm"
                  variant="ghost"
                  aria-pressed={autoKey}
                  title={
                    autoKey
                      ? "Auto-key is on: dragging on the stage between poses adds a pose there"
                      : "Auto-key is off: pick a pose to change it"
                  }
                  onClick={() => setAutoKey(!autoKey)}
                  className={cn(autoKey ? "text-accent" : "text-muted")}
                >
                  <span className={cn("size-2 rounded-full", autoKey ? "bg-bad" : "bg-faint")} />
                  Auto-key
                </Button>
              </FloatBar>
              <FloatBar className="top-3 right-3">
                {views.map(([label, about, on, set]) => {
                  const button = (
                    <Button
                      key={label}
                      size="sm"
                      variant="ghost"
                      aria-pressed={on}
                      title={label === "Ghosts" ? `${about} · right-click for options` : about}
                      onClick={() => set(!on)}
                      onContextMenu={
                        label === "Ghosts"
                          ? (e) => {
                              e.preventDefault();
                              setGhostMenu(true);
                            }
                          : undefined
                      }
                      className={cn(on ? "bg-surface-3 text-fg" : "text-muted")}
                    >
                      {label}
                    </Button>
                  );
                  return label === "Ghosts" ? (
                    <Popover
                      key={label}
                      trigger={button}
                      open={ghostMenu}
                      onOpenChange={(o) => {
                        if (!o) setGhostMenu(false);
                      }}
                      align="end"
                    >
                      <GhostOptions
                        value={ghostOpts}
                        onChange={(ghosts) => {
                          useStageViews.setState({ ghosts });
                          if (!onion) setOnion(true);
                        }}
                      />
                    </Popover>
                  ) : (
                    button
                  );
                })}
                <FloatDivider />
                <IconButton
                  icon={MaximizeIcon}
                  label="Fit to view"
                  shortcut="F"
                  onClick={() => {
                    setFocus(null);
                    setFit((n) => n + 1);
                  }}
                />
              </FloatBar>
              {tool === "bend" && !playing ? (
                <BendBar
                  piece={piece}
                  bendy={Boolean(
                    piece &&
                      (kit.body?.pieces.find((p) => p.name === piece)?.mesh ||
                        kit.body?.hitboxes?.some((h) => h.name === piece)),
                  )}
                  size={bendSize}
                  onSize={(n) => useStageViews.setState({ bendSize: n })}
                  keyed={piece ? bendKeyedAt(move, piece, frame) : false}
                  bent={Boolean(piece && move.deforms?.[piece]?.length)}
                  onStraighten={() => piece && commit(keyBend(move, piece, frame, []))}
                  onUnkey={() => {
                    const at = move.deforms?.[piece ?? ""]?.find(
                      (k) => Math.round(timeOfFrame(k[0], move, feelTiming(move))) === frame,
                    )?.[0];
                    if (piece && at !== undefined)
                      commit(deleteLayerKey(move, { kind: "bend", piece, at }));
                  }}
                />
              ) : null}
              {joint &&
              jointNow &&
              tool !== "pose" &&
              tool !== "pan" &&
              tool !== "bend" &&
              !playing ? (
                <PartBar
                  name={
                    picked.length > 1 ? `${partName(joint)} +${picked.length - 1}` : partName(joint)
                  }
                  tool={tool}
                  values={jointNow}
                  keyed={leadKey}
                  axes={axes}
                  onAxes={(a) => useStageViews.setState({ axes: a })}
                  onEdit={(want, live) =>
                    editJoints(
                      picked.map((n) => ({ joint: n, want })),
                      live,
                    )
                  }
                  onKey={keyPicked}
                  stayPut={<StayPut character={id} />}
                />
              ) : null}
              {playing ? null : (
                <>
                  {kit.body && (joint || piece) ? (
                    <PickPath
                      joints={kit.body.joints}
                      joint={
                        joint ??
                        (piece ? kit.body.pieces.find((p) => p.name === piece)?.joint : null)
                      }
                      piece={joint ? null : piece}
                      onPick={(name) => setPicked([name])}
                      className="absolute bottom-3 left-5 z-10"
                    />
                  ) : null}
                  <ViewSwitches character={id} className="absolute right-5 bottom-3 z-10" />
                </>
              )}
              <PanelToggle
                side="left"
                name="the list"
                open={panels.left}
                onToggle={() => setPanels("left")}
              />
              <PanelToggle
                side="right"
                name="the inspector"
                open={panels.right}
                onToggle={() => setPanels("right")}
              />
              <PanelToggle
                side="bottom"
                name="the timeline"
                open={panels.bottom}
                onToggle={() => setPanels("bottom")}
              />
              {commenting && !playing ? (
                <p className="pointer-events-none absolute top-14 left-1/2 z-10 -translate-x-1/2 rounded-full bg-surface/80 px-3 py-1 text-xs text-muted">
                  Frame {frame}: draw a box on what is off
                </p>
              ) : null}
            </section>
          </div>

          <Resizable
            as="aside"
            id="animate.right"
            edge="left"
            size={280}
            min={220}
            max={560}
            outerClassName={cn(!panels.right && "hidden")}
            className="flex flex-col border-l border-line bg-bg"
          >
            {naming ? (
              <MoveNameField
                key={naming}
                initial={naming === "rename" ? move.name : `${move.name}-copy`}
                action={naming === "rename" ? "Rename" : "Duplicate"}
                onDone={(typed) => {
                  const copy = naming === "copy";
                  setNaming(null);
                  if (typed)
                    void renameMove(typed, copy).catch((e) => toast.error((e as Error).message));
                }}
              />
            ) : null}
            <PanelHead
              className={cn("h-10", naming && "hidden")}
              title={
                heading ? undefined : (
                  <span {...dragRef(`move:${id}/${entry.name}`, title(move.name))}>
                    {title(move.name)}
                  </span>
                )
              }
              actions={
                more.length ? (
                  <Menu
                    trigger={<IconButton size="sm" icon={MoreHorizontal} label="More" />}
                    items={more}
                  />
                ) : null
              }
            >
              {heading ? (
                <Tabs
                  size="sm"
                  value={showing}
                  onChange={setTab}
                  tabs={[
                    { value: "picked", label: heading },
                    { value: "move", label: "Move" },
                  ]}
                  className="min-w-0"
                />
              ) : null}
            </PanelHead>
            <div className="min-h-0 flex-1 overflow-auto">
              {showing === "move" ? (
                <>
                  <FeelSection
                    feel={move.feel}
                    onChange={(key, v, local) =>
                      commit({ ...move, feel: { ...move.feel, [key]: v } }, local)
                    }
                    onReset={() => {
                      const { feel: _f, ...rest } = move;
                      commit(rest);
                    }}
                  />
                  {move.layers?.length ? (
                    <InspectorSection title="Layers">
                      <LayersList file={file} move={move} commit={commit} />
                    </InspectorSection>
                  ) : null}
                  <InspectorSection
                    title={
                      <span {...dragRef(`move:${id}/${entry.name}`, title(move.name))}>
                        Settings
                      </span>
                    }
                  >
                    <MoveSettings move={move} commit={commit} />
                  </InspectorSection>
                  <InspectorSection
                    key={`uses-${move.name}`}
                    title="Used in game"
                    defaultOpen={false}
                  >
                    <Usages refName={`move:${id}/${move.name}`} empty="Nothing plays it yet." />
                  </InspectorSection>
                </>
              ) : beat && beatIndex !== null ? (
                <InspectorSection
                  title={
                    <span
                      {...dragRef(
                        spotRef(file, `/beats/${beatIndex}`),
                        `Beat · ${EFFECT_WORDS[effectKind(beat)].label}`,
                      )}
                    >
                      Beat · {EFFECT_WORDS[effectKind(beat)].label}
                    </span>
                  }
                  meta={
                    <span className="ml-auto font-mono text-2xs text-faint">
                      frame {pad2(beat.at)}
                    </span>
                  }
                >
                  <EffectPanel
                    beat={beat}
                    fps={fps}
                    joints={built?.rig.joints.map((j) => j.name) ?? []}
                    onChange={(b) =>
                      commit({
                        ...move,
                        beats: (move.beats ?? []).map((x, k) => (k === beatIndex ? b : x)),
                      })
                    }
                    onPreview={() => {
                      time.current = Math.max(0, beat.at - Math.round(fps * 0.4)) / fps;
                      setFrame(Math.round(time.current * fps));
                      setPlaying(true);
                    }}
                    onRemove={async () => {
                      if (
                        !(await confirmDelete({
                          title: "Remove this effect?",
                          action: "Remove",
                        }))
                      )
                        return;
                      commit({
                        ...move,
                        beats: (move.beats ?? []).filter((_, k) => k !== beatIndex),
                      });
                      setBeatIndex(null);
                    }}
                  />
                </InspectorSection>
              ) : (
                <>
                  {pose && poseIndex !== null && !joint && !piece ? (
                    <PosePanel
                      drag={spotRef(file, `/poses/${poseIndex}`)}
                      pose={pose}
                      number={posNumber + 1}
                      count={order.length}
                      next={nextPose ? { pose: nextPose.p, index: nextPose.i } : null}
                      gap={nextPose ? (nextPose.at - (timedAt.get(poseIndex) ?? pose.at)) / fps : 0}
                      handles={handles.filter((h) => h.chain.length).map((h) => h.name)}
                      pinned={(n) => Boolean(solved?.state.pins.has(n))}
                      lookOptions={lookOptions}
                      notes={notes}
                      onChange={(next) => setPose(poseIndex, next)}
                      onTravel={(s) => {
                        if (nextPose) setPose(nextPose.i, { ...nextPose.p, spacing: s });
                      }}
                      onTogglePin={togglePin}
                      lean={lean}
                      onLean={setLean}
                    />
                  ) : null}
                  {piece && rig ? (
                    <LayerSection
                      name={
                        pieces.length > 1
                          ? `${partName(piece)} +${pieces.length - 1}`
                          : partName(piece)
                      }
                      frame={frame}
                      looks={pieceLooks(rig, piece)}
                      look={(() => {
                        const own = lookAt(move, piece, frame);
                        return own === undefined
                          ? (rig.data.pieces.find((p) => p.name === piece)?.look ?? null)
                          : own;
                      })()}
                      lookKeyed={(move.looks?.[piece] ?? []).some(
                        (k) => Math.round(timeOfFrame(k[0], move, feelTiming(move))) === frame,
                      )}
                      color={colorAt(move, piece, frame)}
                      colorKeyed={(move.colors?.[piece] ?? []).some(
                        (k) => Math.round(timeOfFrame(k[0], move, feelTiming(move))) === frame,
                      )}
                      keyedHere={pieces.some((p) => layerKeyedAt(move, p, frame))}
                      onLook={lookPieces}
                      onColor={colorPieces}
                      onOrder={stepOrder}
                      onUnkey={unkeyPieces}
                    />
                  ) : null}
                  {piece && pieces.length === 1 ? <LayerSetup kit={kit} name={piece} /> : null}
                  {joint ? (
                    <JointSection
                      name={joint}
                      drag={jointRef(joint)}
                      frame={frame}
                      values={jointNow}
                      keyedHere={jointKeys.has(frame)}
                      onEdit={(want, live) =>
                        editJoints(
                          (picked.length ? picked : [joint]).map((n) => ({
                            joint: n,
                            want,
                          })),
                          live,
                        )
                      }
                      onUnkey={() => commit(unkeyJoint(move, joint, frame))}
                      frames={[...(keyed.get(joint) ?? [])].sort((a, b) => a - b)}
                      character={id}
                      rig={rig}
                      delay={move.offsets?.[joint] ?? 0}
                      onDelay={(n) => {
                        const { [joint]: _old, ...rest } = move.offsets ?? {};
                        const offsets = n ? { ...rest, [joint]: n } : rest;
                        const { offsets: _o, ...base } = move;
                        commit(Object.keys(offsets).length ? { ...base, offsets } : base);
                      }}
                    />
                  ) : null}
                  {joint && kit.body ? (
                    <AmountSection
                      items={rigAmounts(kit.body, joint)}
                      frame={frame}
                      amountOf={(field, name) => amountAt(move, field, name, frame)}
                      keyedAt={(field, name) => amountKeyedAt(move, field, name, frame)}
                      onKey={(field, name, v, local) =>
                        commit(keyAmount(move, field, name, frame, v), local)
                      }
                      onUnkey={(field, name) =>
                        commit(
                          deleteLayerKey(move, {
                            kind: field === "follows" ? "follow" : "path",
                            piece: name,
                            at:
                              move[field]?.[name]?.find(
                                (k) =>
                                  Math.round(timeOfFrame(k[0], move, feelTiming(move))) === frame,
                              )?.[0] ?? -1,
                          }),
                        )
                      }
                    />
                  ) : null}
                </>
              )}
            </div>
          </Resizable>
        </div>

        <Resizable
          id="animate.timeline"
          edge="top"
          size={262}
          min={150}
          max={640}
          className="flex flex-col border-t border-line bg-bg"
          outerClassName={cn(!panels.bottom && "hidden")}
        >
          <Dopesheet
            file={file}
            view={sheet}
            onView={(v) => useStageViews.setState({ sheet: v })}
            curves={{
              channels: curveChannels,
              hidden: hiddenCurves,
              onToggle: (cid, solo) =>
                setHiddenCurves((old) => {
                  if (solo) {
                    const others = curveChannels.map((c) => c.id).filter((c) => c !== cid);
                    const alone = others.every((c) => old.has(c)) && !old.has(cid);
                    return alone ? new Set() : new Set(others);
                  }
                  const next = new Set(old);
                  if (!next.delete(cid)) next.add(cid);
                  return next;
                }),
              empty: picked.length
                ? `${partName(picked[0] ?? "")} has no keys yet. Change it on the stage to key it.`
                : "Pick a joint to see its curves.",
              onDragKeys: (ids, frames, value, done) =>
                dragKeys(ids, done, (base, from) => {
                  const slid = slideKeys(base, from, frames);
                  return {
                    move: nudgeKeyValues(slid.move, slid.ids, (ch) => value / unit(ch)),
                    ids: slid.ids,
                  };
                }),
              onSlopes: (c, f, slopes, done) =>
                dragKeys([], done, (base) => ({
                  move: setKeySlopes(base, c.joint, c.ch, f, {
                    ...(slopes.in !== undefined ? { in: slopes.in / unit(c.ch) } : {}),
                    ...(slopes.out !== undefined ? { out: slopes.out / unit(c.ch) } : {}),
                  }),
                  ids: [...keySel],
                })),
            }}
            loop={loopRange}
            onLoop={setLoopRange}
            layers={shownLayers}
            onPickLayerKey={(row, k) => {
              jumpTo(k.frame);
              pickLayer(row);
            }}
            onPickLayer={pickLayer}
            pickedLayers={pickedLayers}
            onDeleteKeys={dropKeys}
            onScaleKeys={stretchKeys}
            fps={fps}
            total={total}
            frame={frame}
            liveFrame={liveFrame}
            playing={playing}
            poses={order.map(({ p, i, at }) => ({
              index: i,
              at,
              label: poseName(p),
              // The picked poses; with none picked, the open one.
              selected: [...keySel].some((id) => poseOf(id) !== null)
                ? keySel.has(poseId(i))
                : poseIndex === i,
              locked: feelSet && at !== p.at,
              spacing: plainOf(p.spacing),
              thumb: thumbs.get(i),
            }))}
            rows={rows}
            showPoses={shows("poses")}
            showBeats={shows("beats")}
            tools={
              <SheetTools
                filter={sheetFilter ? new Set(sheetFilter) : null}
                onFilter={(f) =>
                  useStageViews.setState(
                    f ? { sheetFilter: [...f], lastFilter: [...f] } : { sheetFilter: null },
                  )
                }
                onFilterFlip={() =>
                  useStageViews.setState((s) => ({
                    sheetFilter: s.sheetFilter ? null : s.lastFilter,
                  }))
                }
                onSelect={() => setPicked(rows.map((r) => r.id))}
                onKeyShown={keyShown}
                picked={keySel.size}
                canPaste={Boolean(clip?.picks)}
                onCopy={copyPick}
                onCut={cutKeys}
                onDelete={() => dropKeys([...keySel])}
                onPaste={pasteClip}
                kind={curveKindOf(move, keySel)}
                canKind={[...keySel].some(isJointKey)}
                onKind={(k) => commit(setCurveKind(move, keySel, k))}
                toggles={new Set(toggles)}
                onToggle={(t) =>
                  useStageViews.setState((s) => ({
                    toggles: s.toggles.includes(t)
                      ? s.toggles.filter((x) => x !== t)
                      : [
                          // Shift and Offset can't both be on.
                          ...s.toggles.filter(
                            (x) => !(t !== "adjust" && x !== "adjust" && x !== t),
                          ),
                          t,
                        ],
                  }))
                }
                loop={loopRange}
                frame={frame}
                total={total}
                onLoop={setLoopRange}
              />
            }
            selectedRow={joint}
            onSelectRow={setJoint}
            keySel={keySel}
            onSelectKeys={selectKeys}
            onMoveKeys={moveKeys}
            keyMenu={keyMenu}
            effects={(move.beats ?? []).map((b, i) => ({
              index: i,
              at: b.at,
              kind: effectKind(b),
              label: EFFECT_WORDS[effectKind(b)].label,
              selected: beatIndex === i,
              wave: b.sound ? sounds?.find((x) => x.id === b.sound)?.url : null,
            }))}
            onScrub={scrubTo}
            onLength={(f, done) =>
              commit(
                {
                  ...move,
                  length: Math.max(1, Math.round((move.length * f) / total)),
                },
                !done,
              )
            }
            onSelectPose={selectPose}
            onRetimePose={(i, t, done) => {
              // Curve, colour and order keys and beats around it stretch with the pose.
              commit(retimePose(move, i, Math.max(1, t)), !done);
              jumpTo(t);
            }}
            onSpacing={(i) => {
              const p = move.poses[i];
              if (!p) return;
              const next =
                SPACING_CYCLE[(SPACING_CYCLE.indexOf(plainOf(p.spacing) as PlainSpacing) + 1) % 4];
              setPose(i, { ...p, spacing: next ?? "smooth" });
            }}
            onStepPose={stepPose}
            onAddPose={addPose}
            onSelectEffect={(i) => {
              setBeatIndex(i);
              setPoseIndex(null);
            }}
            onMoveEffect={(i, t, done) => {
              const beats = (move.beats ?? []).map((b, k) => (k === i ? { ...b, at: t } : b));
              commit({ ...move, beats }, !done);
            }}
            onAddEffect={addEffect}
          />
        </Resizable>
      </div>

      <ShiftLoopDialog
        open={shifting}
        length={move.length}
        onClose={() => setShifting(false)}
        onShift={(by) => {
          commit(shiftLoop(move, by));
          setKeySel(new Set());
        }}
      />
      <DeleteDialog
        id={id}
        move={entry.name}
        open={deleting}
        onClose={() => setDeleting(false)}
        onDelete={async () => {
          if (!project) return;
          await rpc("anim.move.delete", { project, id, name: entry.name });
          dropDraft(`${project}/${id}/move/${entry.name}`);
          navigate("characters", [id, "moves"]);
        }}
      />
    </div>
  );
}

const pad2 = (f: number) => String(Math.round(f)).padStart(2, "0");

/** The curve view shows scale as %; values there over this are the file's. */
const unit = (ch: CurveChannel) => (ch.startsWith("scale") ? 100 : 1);

/** The character's mix times (`mixes.json`: `{"run→idle": 0.2}`), when it has them. */
function useMixes(id: string): Record<string, number> {
  const project = useProjectId();
  const [mixes, setMixes] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!project) return;
    let live = true;
    fetch(fileUrl(project, `.daichi/characters/${id}/mixes.json`))
      .then((r) => (r.ok ? r.json() : {}))
      .then((m: Record<string, number>) => {
        if (live) setMixes(m && typeof m === "object" ? m : {});
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [project, id]);
  return mixes;
}

/** The playhead frame, ticking on its own while the move plays; click it to type a frame. */
function FrameField({
  read,
  on,
  frame,
  total,
  onJump,
}: {
  read: () => number;
  on: boolean;
  frame: number;
  total: number;
  onJump: (frame: number) => void;
}) {
  const f = useLive(() => (on ? Math.round(read()) : frame), on);
  const [typed, setTyped] = useState<string | null>(null);
  if (typed !== null)
    return (
      <input
        // biome-ignore lint/a11y/noAutofocus: opened by a click to type a frame
        autoFocus
        aria-label="Go to frame"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => setTyped(null)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            const n = Number(typed);
            if (Number.isFinite(n)) onJump(Math.max(0, Math.min(total, Math.round(n))));
            setTyped(null);
          } else if (e.key === "Escape") setTyped(null);
        }}
        className="h-6 w-10 rounded-[var(--radius-small)] border border-accent bg-bg-2 px-1 text-center text-fg outline-none"
      />
    );
  return (
    <button
      type="button"
      title="Click to type a frame"
      onClick={() => setTyped(String(f))}
      className="rounded-[var(--radius-small)] px-1 text-fg hover:bg-surface-3"
    >
      {pad2(f)}
    </button>
  );
}

/** Speeds playback offers. */
const SPEEDS = [0.25, 0.5, 1, 2] as const;
const speedWord = (v: number) => (v === 0.25 ? "¼×" : v === 0.5 ? "½×" : `${v}×`);

/** Beside Play: how fast it plays, stepped from key to key, and a move to play into after. */
function Playback({
  speed,
  stepped,
  then,
  moves,
  onSpeed,
  onStepped,
  onThen,
}: {
  speed: number;
  stepped: boolean;
  then: string | null;
  moves: string[];
  onSpeed: (v: number) => void;
  onStepped: (on: boolean) => void;
  onThen: (name: string | null) => void;
}) {
  const changed = speed !== 1 || stepped || then;
  return (
    <Popover
      align="center"
      className="w-64"
      trigger={
        <button
          type="button"
          title="Playback: speed, poses only, play into another move"
          className={cn(
            "h-6 min-w-8 rounded-[var(--radius-control)] px-1.5 font-mono text-2xs hover:bg-surface-3",
            changed ? "text-accent" : "text-muted",
          )}
        >
          {speedWord(speed)}
        </button>
      }
    >
      <div className="grid gap-3">
        <PropGrid>
          <PropLabel own={speed !== 1}>Speed</PropLabel>
          <Segmented
            size="sm"
            label="Speed"
            value={String(speed)}
            onChange={(v) => onSpeed(Number(v))}
            options={SPEEDS.map((v) => ({
              value: String(v),
              label: speedWord(v),
            }))}
          />
        </PropGrid>
        <div className="flex items-start gap-3">
          <div className="grid gap-0.5">
            <span className="text-xs text-fg">Poses only</span>
            <span className="text-2xs text-faint">Jumps from key to key, no in-betweens</span>
          </div>
          <span className="ml-auto pt-0.5">
            <Switch label="Poses only" checked={stepped} onChange={onStepped} />
          </span>
        </div>
        <div className="grid gap-1">
          <span className="text-xs text-fg">Then play</span>
          <Select
            size="sm"
            label="Then play"
            value={then ?? "__none"}
            onChange={(v) => onThen(v === "__none" ? null : v)}
            options={[
              { value: "__none", label: "Nothing (this move only)" },
              ...moves.map((m) => ({ value: m, label: title(m) })),
            ]}
          />
          <span className="text-2xs text-faint">
            Plays this move blending into the next, as the game will
          </span>
        </div>
      </div>
    </Popover>
  );
}

/** Ghost choices: which frames, how many, their colours, picked parts only, and a spread. */
function GhostOptions({
  value,
  onChange,
}: {
  value: GhostView;
  onChange: (next: GhostView) => void;
}) {
  const set = (patch: Partial<GhostView>) => onChange({ ...value, ...patch });
  const tint = (i: 0 | 1) => (
    <span className="flex items-center gap-1">
      {GHOST_TINTS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Ghost colour ${c}`}
          aria-pressed={value.colors[i] === c}
          onClick={() => {
            const colors: [string, string] = [...value.colors];
            colors[i] = c;
            set({ colors });
          }}
          className={cn(
            "size-4 rounded-full border",
            value.colors[i] === c ? "border-fg" : "border-line-2",
          )}
          // Picture colours (what the ghosts are tinted), not interface ones.
          style={{ background: c }}
        />
      ))}
    </span>
  );
  return (
    <div className="grid gap-3">
      <Segmented
        size="sm"
        label="Ghosts of"
        value={value.mode}
        onChange={(mode) => set({ mode })}
        options={[
          {
            value: "poses",
            label: "Poses",
            hint: "The poses around this frame",
          },
          {
            value: "frames",
            label: "Frames",
            hint: "Every few frames around this one",
          },
        ]}
        className="grid w-full grid-cols-2"
      />
      <PropGrid>
        {value.mode === "frames" ? (
          <>
            <PropLabel>Every</PropLabel>
            <Stepper
              label="Every"
              value={value.every}
              step={1}
              min={1}
              format={(v) => `${v} f`}
              onChange={(every) => set({ every })}
            />
          </>
        ) : null}
        <PropLabel>Before</PropLabel>
        <Stepper
          label="Ghosts before"
          value={value.before}
          step={1}
          min={0}
          format={(v) => String(Math.min(6, v))}
          onChange={(before) => set({ before: Math.min(6, before) })}
        />
        <PropLabel>After</PropLabel>
        <Stepper
          label="Ghosts after"
          value={value.after}
          step={1}
          min={0}
          format={(v) => String(Math.min(6, v))}
          onChange={(after) => set({ after: Math.min(6, after) })}
        />
        <PropLabel>Before tint</PropLabel>
        {tint(0)}
        <PropLabel>After tint</PropLabel>
        {tint(1)}
        <PropLabel title="Shifts each ghost this far, to see feet slide">Spread</PropLabel>
        <div className="grid grid-cols-2 gap-1">
          {([0, 1] as const).map((i) => (
            <AxisField
              key={i}
              axis={i ? "y" : "x"}
              value={value.slide[i]}
              step={1}
              onCommit={(v) => {
                const slide: [number, number] = [...value.slide];
                slide[i] = v;
                set({ slide });
              }}
            />
          ))}
        </div>
      </PropGrid>
      <div className="flex items-center gap-3">
        <span className="text-xs text-fg">Picked parts only</span>
        <span className="ml-auto">
          <Switch
            label="Picked parts only"
            checked={value.picked}
            onChange={(on) => set({ picked: on })}
          />
        </span>
      </div>
    </div>
  );
}

type PanelSide = "left" | "right" | "bottom";
const PANELS_KEY = "daichi.animate.panels";

/** Which panels around the stage are open, kept per machine; the setter flips one. */
function usePanels(): [Record<PanelSide, boolean>, (side: PanelSide) => void] {
  const [open, setOpen] = useState<Record<PanelSide, boolean>>(() => {
    const all = { left: true, right: true, bottom: true };
    try {
      return {
        ...all,
        ...JSON.parse(localStorage.getItem(PANELS_KEY) ?? "{}"),
      };
    } catch {
      return all;
    }
  });
  const flip = (side: PanelSide) =>
    setOpen((o) => {
      const next = { ...o, [side]: !o[side] };
      try {
        localStorage.setItem(PANELS_KEY, JSON.stringify(next));
      } catch {
        // Storage is blocked: the panels just don't stay put.
      }
      return next;
    });
  return [open, flip];
}

type ViewBox = { x: number; y: number; width: number; height: number };

/**
 * A joint's box as drawn now (rig space): its pictures and its children's. A joint with none is
 * framed around its point. At least a tenth of the character's height, so F never zooms to a dot.
 */
function partBox(rig: Rig, resolve: ResolveRegion, name: string, height: number): ViewBox | null {
  const root = rig.data.joints.findIndex((j) => j.name === name);
  if (root < 0) return null;
  // Parents come before children: one pass finds every joint below this one.
  const under = new Set([root]);
  rig.data.joints.forEach((j, i) => {
    if (under.has(j.parent)) under.add(i);
  });
  const list = drawList(rig, resolve, {
    skip: (piece) => !under.has(rig.data.pieces[piece]?.joint ?? -1),
  });
  const o = root * 6;
  const b = drawBounds(list) ?? {
    x: rig.world[o + 4] ?? 0,
    y: rig.world[o + 5] ?? 0,
    width: 0,
    height: 0,
  };
  const min = height * 0.1;
  const w = Math.max(b.width, min);
  const h = Math.max(b.height, min);
  return {
    x: b.x + (b.width - w) / 2,
    y: b.y + (b.height - h) / 2,
    width: w,
    height: h,
  };
}

/** Pan moves the view; Pose drags the dots; Bend bends a picture; the rest pick a part and key it. */
type StageTool = "pan" | "pose" | "bend" | JointTool;

/** The stage tool and view toggles, kept while switching between moves. */
/** Ghost choices (kept per session, like the other stage views). */
type GhostView = {
  mode: "poses" | "frames";
  every: number;
  before: number;
  after: number;
  /** Before and after tints, `#rrggbb`. */
  colors: [string, string];
  /** Only the picked parts (and what hangs from them). */
  picked: boolean;
  /** Each ghost shifted this far per step from now (rig units), to see feet slide. */
  slide: [number, number];
};
/** The ghost tints offered (picture colours: what the ghosts are drawn with). */
const GHOST_TINTS = ["#8c99ff", "#bf99ff", "#7ee2a8", "#ff8095", "#f5c451", "#5ba8f5"];
type StageViews = {
  tool: StageTool;
  axes: Axes;
  /** The Bend tool's brush reach, screen px. */
  bendSize: number;
  sheet: "keys" | "curves";
  speed: number;
  stepped: boolean;
  ghosts: GhostView;
  arcs: boolean;
  autoKey: boolean;
  onion: boolean;
  silhouette: boolean;
  /** The stage shows the Build pose instead of the move. */
  still: boolean;
  xray: boolean;
  /** The timeline's filter (null: everything) and the last one set (right-click flips to it). */
  sheetFilter: SheetFilter[] | null;
  lastFilter: SheetFilter[] | null;
  /** The timeline's Shift, Offset and Adjust toggles that are on. */
  toggles: DragToggle[];
};
const useStageViews = create<StageViews>(() => ({
  tool: "move",
  axes: "world",
  bendSize: 40,
  sheet: "keys",
  speed: 1,
  stepped: false,
  ghosts: {
    mode: "poses",
    every: 3,
    before: 1,
    after: 1,
    colors: ["#8c99ff", "#bf99ff"],
    picked: false,
    slide: [0, 0],
  },
  arcs: true,
  autoKey: true,
  onion: true,
  silhouette: false,
  still: false,
  xray: false,
  sheetFilter: null,
  lastFilter: null,
  toggles: [],
}));
function useStageView(
  key: "arcs" | "autoKey" | "onion" | "silhouette" | "still" | "xray",
): [boolean, (on: boolean) => void] {
  const on = useStageViews((s) => s[key]);
  const set = useCallback((v: boolean) => useStageViews.setState({ [key]: v }), [key]);
  return [on, set];
}

/** The stage tools, top to bottom, with their keys. */
const TOOLS: {
  value: StageTool;
  name: string;
  label: string;
  key: string;
  /** Left out of the bar on the stage (still on its key). */
  icon?: IconType;
}[] = [
  {
    value: "pan",
    name: "Pan",
    label: "Pan: drag to move the view",
    key: "Q",
    icon: Hand,
  },
  { value: "move", name: "Move", label: "Move a part", key: "W", icon: Move },
  { value: "pose", name: "Pose", label: "Pose: drag the dots", key: "P" },
  {
    value: "rotate",
    name: "Turn",
    label: "Turn a part",
    key: "E",
    icon: RotateCw,
  },
  {
    value: "scale",
    name: "Size",
    label: "Size a part",
    key: "R",
    icon: ScalingIcon,
  },
  {
    value: "shear",
    name: "Shear",
    label: "Shear a part",
    key: "T",
    icon: ShearIcon,
  },
  {
    value: "bend",
    name: "Bend",
    label: "Bend a picture: drag its mesh at this frame",
    key: "M",
    icon: MeshIcon,
  },
];
/** The channels each part tool changes (what its key button keys). */
const TOOL_CHANNELS: Record<JointTool, readonly KeyedChannel[]> = {
  rotate: ["rotate"],
  move: ["x", "y"],
  scale: ["scaleX", "scaleY"],
  shear: ["shearX", "shearY"],
};

/** The filter that shows a joint channel's keys, and the one each stage tool shows. */
const CHANNEL_FILTER: Record<CurveChannel, SheetFilter> = {
  rotate: "rotate",
  x: "move",
  y: "move",
  scaleX: "scale",
  scaleY: "scale",
  shearX: "shear",
  shearY: "shear",
};
const JOINT_FILTERS: SheetFilter[] = ["rotate", "move", "scale", "shear"];
const TOOL_FILTER: Partial<Record<StageTool, SheetFilter>> = {
  rotate: "rotate",
  move: "move",
  scale: "scale",
  shear: "shear",
  bend: "bend",
};

/**
 * What Mod+C copied (kept across moves: paste it into another): keys on the timeline, or the
 * picked parts' pose at a frame.
 */
let clip: {
  picks?: PickClip;
  parts?: { joint: string; values: Record<KeyedChannel, number> }[];
} | null = null;

const TOOL_KEYS: Record<string, StageTool> = Object.fromEntries(
  TOOLS.map((t) => [t.key.toLowerCase(), t.value]),
);

const KEY_WORDS = {
  here: "Keyed at this frame. Click to remove the key",
  elsewhere: "Keyed at other frames. Click to key it here",
  none: "Not keyed yet. Click to key it here",
} as const;

/**
 * Under the stage with the Bend tool: the picked layer, the brush size, and its bend key at this
 * frame (straighten it here, or take the key away).
 */
function BendBar({
  piece,
  bendy,
  size,
  onSize,
  keyed,
  bent,
  onStraighten,
  onUnkey,
}: {
  piece: string | null;
  /** The layer has a mesh to bend. */
  bendy: boolean;
  size: number;
  onSize: (n: number) => void;
  keyed: boolean;
  /** It is bent somewhere in this move. */
  bent: boolean;
  onStraighten: () => void;
  onUnkey: () => void;
}) {
  return (
    <FloatBar className="bottom-6 left-1/2 max-w-[calc(100%-2rem)] -translate-x-1/2 gap-1.5 px-2">
      {!piece || !bendy ? (
        <span className="px-1 text-xs text-muted">
          {piece
            ? `${partName(piece)} has no mesh: give it one in Layers with its Bend tool`
            : "Click a picture with a mesh to bend it"}
        </span>
      ) : (
        <>
          <span className="max-w-32 truncate text-xs font-medium text-fg">{partName(piece)}</span>
          <FloatDivider />
          <span className="px-1 text-xs text-faint">Drag to bend it here</span>
          <div className="w-24" title="Brush size: [ and ] change it">
            <NumberField label="Size" min={4} max={400} value={size} onCommit={onSize} />
          </div>
          {bent ? (
            <>
              <FloatDivider />
              <Button
                size="sm"
                variant="ghost"
                title="Key it unbent at this frame"
                onClick={onStraighten}
              >
                Straighten
              </Button>
            </>
          ) : null}
          {keyed ? (
            <Button size="sm" variant="ghost" onClick={onUnkey}>
              Remove key
            </Button>
          ) : null}
        </>
      )}
    </FloatBar>
  );
}

/**
 * Under the stage while a part is picked: its name, the numbers the tool changes (typed values
 * go to every picked part), Move's axes, and the key button (Spine's toolbar, in one row).
 */
function PartBar({
  name,
  tool,
  values,
  keyed,
  axes,
  onAxes,
  onEdit,
  onKey,
  stayPut,
}: {
  name: string;
  tool: JointTool;
  values: Record<KeyedChannel, number>;
  keyed: "here" | "elsewhere" | "none";
  axes: Axes;
  onAxes: (axes: Axes) => void;
  onEdit: (want: Partial<Record<KeyedChannel, number>>, live?: boolean) => void;
  onKey: () => void;
  /** The Children stay put switch. */
  stayPut: ReactNode;
}) {
  const round = (ch: KeyedChannel) =>
    ch.startsWith("scale") ? Math.round(values[ch] * 100) / 100 : Math.round(values[ch] * 10) / 10;
  const pair = (a: KeyedChannel, b: KeyedChannel, step: number, suffix?: string) =>
    ([a, b] as const).map((ch, k) => (
      <div key={ch} className="w-[84px]">
        <AxisField
          axis={k ? "y" : "x"}
          value={round(ch)}
          step={step}
          {...(suffix ? { suffix } : {})}
          onCommit={(v) => onEdit({ [ch]: v })}
          onLive={(v) => onEdit({ [ch]: v }, true)}
        />
      </div>
    ));
  return (
    <FloatBar className="bottom-6 left-1/2 max-w-[calc(100%-2rem)] -translate-x-1/2 gap-1.5 px-2">
      <span className="max-w-32 truncate text-xs font-medium text-fg">{name}</span>
      <FloatDivider />
      {tool === "rotate" ? (
        <div className="w-24">
          <NumberField
            label="Turn"
            value={round("rotate")}
            step={1}
            suffix="°"
            onCommit={(v) => onEdit({ rotate: v })}
            onLive={(v) => onEdit({ rotate: v }, true)}
          />
        </div>
      ) : tool === "move" ? (
        pair("x", "y", 1)
      ) : tool === "scale" ? (
        pair("scaleX", "scaleY", 0.05)
      ) : (
        pair("shearX", "shearY", 1, "°")
      )}
      {tool === "move" ? (
        <Segmented
          size="sm"
          label="Arrows follow"
          value={axes}
          onChange={onAxes}
          options={[
            { value: "local", label: "Local", hint: "Along the part itself" },
            {
              value: "parent",
              label: "Parent",
              hint: "Along the part it hangs from",
            },
            { value: "world", label: "World", hint: "Along the screen" },
          ]}
        />
      ) : null}
      <FloatDivider />
      {stayPut}
      <FloatDivider />
      <button
        type="button"
        onClick={onKey}
        title={`${KEY_WORDS[keyed]} (K)`}
        aria-label={KEY_WORDS[keyed]}
        className="grid size-7 place-items-center rounded-[var(--radius-control)] hover:bg-surface-3"
      >
        <span
          className={cn(
            "size-2.5 rotate-45 rounded-[2px] border-2",
            keyed === "here"
              ? "border-ok bg-ok"
              : keyed === "elsewhere"
                ? "border-accent"
                : "border-faint",
          )}
        />
      </button>
    </FloatBar>
  );
}

/** A `#rrggbbaa` colour's fade, 0–1. */
const alphaOf = (hex: string) => Number.parseInt(hex.slice(7, 9) || "ff", 16) / 255;
/** `#rrggbb` with a fade, as `#rrggbbaa`. */
const withAlpha = (hex: string, a: number) =>
  `${hex.slice(0, 7)}${Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, "0")}`;

/** The pictures a piece can show (its looks), its own first. */
function pieceLooks(rig: Rig, name: string): string[] {
  const i = rig.data.pieces.findIndex((p) => p.name === name);
  const own = rig.data.pieces[i]?.look;
  const names = new Set<string>(own ? [own] : []);
  for (const o of rig.data.outfits) for (const n of o.looks.get(i)?.keys() ?? []) names.add(n);
  return [...names];
}

/**
 * The picked layer inside the move: the picture it shows, its colour and fade, and its place in
 * the draw order, each keyed at the frame on screen and held from there.
 */
function LayerSection({
  name,
  frame,
  looks,
  look,
  lookKeyed,
  color,
  colorKeyed,
  keyedHere,
  onLook,
  onColor,
  onOrder,
  onUnkey,
}: {
  name: string;
  frame: number;
  looks: string[];
  /** The picture it shows here (null: hidden). */
  look: string | null;
  lookKeyed: boolean;
  /** `#rrggbbaa` here. */
  color: string;
  colorKeyed: boolean;
  keyedHere: boolean;
  onLook: (look: string | null) => void;
  /** A new colour or fade (each picked layer keeps the other). */
  onColor: (change: { rgb?: string; alpha?: number }, local: boolean) => void;
  onOrder: (step: 1 | -1 | "front" | "back") => void;
  onUnkey: () => void;
}) {
  const rgb = color.slice(0, 7);
  const alpha = alphaOf(color);
  return (
    <InspectorSection
      title={`Layer · ${name}`}
      actions={
        keyedHere ? (
          <Button size="sm" variant="ghost" onClick={onUnkey}>
            Remove key
          </Button>
        ) : null
      }
    >
      <p className="mb-2 text-2xs text-faint">Changes here are keyed at frame {pad2(frame)}</p>
      <PropGrid>
        <PropLabel own={lookKeyed}>Picture</PropLabel>
        <Select
          size="sm"
          label="Picture"
          value={look ?? "__hidden"}
          onChange={(v) => onLook(v === "__hidden" ? null : v)}
          options={[
            ...looks.map((l) => ({ value: l, label: partName(l) })),
            { value: "__hidden", label: "Hidden" },
          ]}
        />
        <PropLabel own={colorKeyed}>Colour</PropLabel>
        <Popover
          className="w-64"
          trigger={
            <button
              type="button"
              aria-label="Colour"
              className="flex h-7 items-center gap-2 rounded-[var(--radius-control)] border border-line bg-bg-2 px-2 text-left text-xs text-muted hover:bg-surface-2"
            >
              <span
                className="checker size-4 shrink-0 overflow-hidden rounded-[var(--radius-small)] border border-line-2"
                // The layer's own colour (picture data), not an interface colour.
                style={{ background: rgb }}
              />
              <span className="font-mono">{rgb}</span>
            </button>
          }
        >
          <ColorPicker
            value={rgb}
            onChange={(hex) => onColor({ rgb: hex }, true)}
            onCommit={(hex) => onColor({ rgb: hex }, false)}
            swatches={["#ffffff", "#ff5a5a", "#000000"]}
          />
        </Popover>
        <PropLabel own={colorKeyed && alpha < 1} title="See-through: 0% is gone">
          Fade
        </PropLabel>
        <div className="flex min-w-0 items-center gap-2">
          <Slider
            label="Fade"
            value={alpha}
            min={0}
            max={1}
            step={0.05}
            onChange={(a) => onColor({ alpha: a }, true)}
            onCommit={(a) => onColor({ alpha: a }, false)}
            className="min-w-0 flex-1"
          />
          <span className="w-9 shrink-0 text-right font-mono text-2xs text-muted tabular-nums">
            {Math.round(alpha * 100)}%
          </span>
        </div>
        <PropLabel title="Its place among the layers from this frame on">Order</PropLabel>
        <div className="grid grid-cols-2 gap-1">
          <Button
            size="sm"
            variant="ghost"
            title="Send back ([) · Shift: to the very back"
            onClick={(e) => onOrder(e.shiftKey ? "back" : -1)}
          >
            Back
          </Button>
          <Button
            size="sm"
            variant="ghost"
            title="Bring forward (]) · Shift: to the very front"
            onClick={(e) => onOrder(e.shiftKey ? "front" : 1)}
          >
            Forward
          </Button>
        </div>
      </PropGrid>
    </InspectorSection>
  );
}

/** A name box over the inspector for renaming or copying the open move. */
function MoveNameField({
  initial,
  action,
  onDone,
}: {
  initial: string;
  action: string;
  /** The typed name, or null when cancelled. */
  onDone: (typed: string | null) => void;
}) {
  const [typed, setTyped] = useState(initial);
  return (
    <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-line px-2">
      <input
        // biome-ignore lint/a11y/noAutofocus: opened from the menu to type a name
        autoFocus
        aria-label="Move name"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") onDone(typed.trim() || null);
          else if (e.key === "Escape") onDone(null);
        }}
        className="h-7 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-bg-2 px-2 text-sm text-fg outline-none focus:border-accent"
      />
      <Button size="sm" variant="primary" onClick={() => onDone(typed.trim() || null)}>
        {action}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => onDone(null)}>
        Cancel
      </Button>
    </div>
  );
}

function JointSection({
  name,
  drag,
  frame,
  values,
  keyedHere,
  onEdit,
  onUnkey,
  frames,
  character,
  rig,
  delay,
  onDelay,
}: {
  name: string;
  character: string;
  /** The rig as shown at this frame. */
  rig: Rig | null;
  /** What its header drags into Ask Daichi as. */
  drag: string | undefined;
  frame: number;
  /** Its values at this frame (null while the move bakes). */
  values: Record<KeyedChannel, number> | null;
  /** It has its own key at this frame. */
  keyedHere: boolean;
  onEdit: (want: Partial<Record<KeyedChannel, number>>, live?: boolean) => void;
  onUnkey: () => void;
  frames: number[];
  delay: number;
  onDelay: (frames: number) => void;
}) {
  return (
    <>
      <InspectorSection
        title={
          <span {...(drag ? dragRef(drag, partName(name)) : {})}>Joint · {partName(name)}</span>
        }
        meta={
          frames.length ? (
            <Badge tone="accent" mono>
              {frames.length === 1 ? `keyed at ${pad2(frames[0] ?? 0)}` : `${frames.length} keys`}
            </Badge>
          ) : (
            <Badge>not keyed</Badge>
          )
        }
        actions={
          keyedHere ? (
            <Button size="sm" variant="ghost" onClick={onUnkey}>
              Remove key
            </Button>
          ) : null
        }
      >
        <p className="mb-2 flex items-center gap-2 text-2xs text-faint">
          <span className="truncate font-mono">{name}</span>
          <span className="ml-auto shrink-0">
            {keyedHere ? `Key at frame ${pad2(frame)}` : "Change a value to key it"}
          </span>
        </p>
        <PropGrid>
          {values ? (
            <JointNumbers
              character={character}
              rig={rig}
              joint={name}
              values={values}
              own={() => keyedHere}
              onEdit={onEdit}
            />
          ) : null}
        </PropGrid>
      </InspectorSection>
      <InspectorSection title="More" defaultOpen={false}>
        <PropGrid>
          <PropLabel own={delay > 0} title="Arrives this many frames after the pose">
            Delay
          </PropLabel>
          <Stepper
            label="Delay"
            value={delay}
            step={1}
            min={0}
            format={(v) => `${v} f`}
            onChange={onDelay}
          />
        </PropGrid>
      </InspectorSection>
    </>
  );
}

function FeelSection({
  feel,
  onChange,
  onReset,
}: {
  feel: MoveFile["feel"];
  onChange: (key: keyof NonNullable<MoveFile["feel"]>, value: number, local: boolean) => void;
  onReset: () => void;
}) {
  const own = (f: (typeof FEEL_WORDS)[number]) =>
    Math.abs((feel?.[f.key] ?? f.neutral) - f.neutral) > 1e-3;
  const changed = FEEL_WORDS.some(own);
  return (
    <InspectorSection
      title="Feel"
      meta={<Badge>whole move</Badge>}
      actions={
        changed ? (
          <Button size="sm" variant="ghost" onClick={onReset}>
            Reset
          </Button>
        ) : null
      }
    >
      <PropGrid>
        {FEEL_WORDS.map((f) => {
          const v = feel?.[f.key] ?? f.neutral;
          return (
            <Fragment key={f.key}>
              <PropLabel own={own(f)} title={f.hint}>
                {f.label}
              </PropLabel>
              <div className="flex min-w-0 items-center gap-2" title={f.hint}>
                <Slider
                  label={f.label}
                  value={v}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(n) => onChange(f.key, n, true)}
                  onCommit={(n) => onChange(f.key, n, false)}
                  className="min-w-0 flex-1"
                />
                <span className="w-9 shrink-0 text-right font-mono text-2xs text-muted tabular-nums">
                  {Math.round(v * 100)}%
                </span>
              </div>
            </Fragment>
          );
        })}
      </PropGrid>
    </InspectorSection>
  );
}

function LayersList({
  file,
  move,
  commit,
}: {
  /** The move's file. */
  file: string;
  move: MoveFile;
  commit: (next: MoveFile, local?: boolean) => void;
}) {
  const layers = move.layers ?? [];
  if (!layers.length)
    return (
      <p className="text-xs text-faint">
        No layers. Layers add a motion over the whole move, like breathing or a shake.
      </p>
    );
  const set = (i: number, patch: Partial<(typeof layers)[number]>, local = false) =>
    commit(
      {
        ...move,
        layers: layers.map((l, k) => (k === i ? { ...l, ...patch } : l)),
      },
      local,
    );
  return (
    <div className="grid gap-3">
      {layers.map((l, i) => (
        <div key={l.name} className="grid gap-1.5">
          <div className="flex items-center gap-2">
            <span
              className="min-w-0 flex-1 truncate text-sm text-fg"
              {...dragRef(spotRef(file, `/layers/${i}`), title(l.name))}
            >
              {title(l.name)}
            </span>
            <Switch
              label={`${title(l.name)} on`}
              checked={!l.mute}
              onChange={(on) => set(i, { mute: !on })}
            />
          </div>
          <div className="grid grid-cols-[1fr_36px] items-center gap-3">
            <Slider
              label={`${title(l.name)} amount`}
              value={l.weight ?? 1}
              min={0}
              max={2}
              step={0.05}
              onChange={(n) => set(i, { weight: n }, true)}
              onCommit={(n) => set(i, { weight: n })}
            />
            <span className="text-right font-mono text-2xs text-muted">
              {Math.round((l.weight ?? 1) * 100)}%
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** The picked pose: what it is, how it travels to the next, pins and hand shapes. */
function PosePanel({
  drag,
  pose,
  number,
  count,
  next,
  gap,
  handles,
  pinned,
  lookOptions,
  notes,
  onChange,
  onTravel,
  onTogglePin,
  lean,
  onLean,
}: {
  /** What its header drags into Ask Daichi as. */
  drag: string;
  pose: PoseFile;
  /** An in-between: where it sits from the pose before (0) to the one after (1). */
  lean: number | null;
  onLean: (t: number, local: boolean) => void;
  number: number;
  count: number;
  next: { pose: PoseFile; index: number } | null;
  /** Seconds to the next pose. */
  gap: number;
  handles: string[];
  pinned: (name: string) => boolean;
  lookOptions: (handle: string) => string[];
  notes: string[];
  onChange: (pose: PoseFile) => void;
  onTravel: (s: Exclude<PoseFile["spacing"], unknown[] | undefined>) => void;
  onTogglePin: (name: string) => void;
}) {
  const role = roleOf(pose);
  const looks = handles
    .map((h) => ({ h, options: lookOptions(h) }))
    .filter((l) => l.options.length);
  const goals = goalsOf(pose);
  return (
    <>
      <InspectorSection
        title={<span {...dragRef(drag, `Pose ${number}`)}>This pose</span>}
        meta={
          <span className="ml-auto font-mono text-2xs text-faint">
            {number} of {count}
          </span>
        }
      >
        <PropGrid>
          <PropLabel own={Boolean(pose.role)}>Kind</PropLabel>
          <Select
            size="sm"
            label="Kind of pose"
            value={role}
            onChange={(r) => onChange({ ...pose, role: r })}
            options={ROLES.map((r) => ({
              value: r,
              label: ROLE_WORDS[r].label,
            }))}
          />
        </PropGrid>
        <p className="mt-1.5 text-2xs text-faint">{ROLE_WORDS[role].about}</p>
        {notes.length ? (
          <div className="mt-2 grid gap-1 rounded-[var(--radius-control)] border border-warn/40 bg-warn/10 p-2">
            {notes.map((n) => (
              <p key={n} className="text-xs text-warn">
                {n}
              </p>
            ))}
          </div>
        ) : null}
      </InspectorSection>
      <InspectorSection
        title="Keep in place"
        meta={<span className="ml-auto text-2xs text-faint">tap a hand or foot</span>}
      >
        <PinFigure handles={handles} pinned={pinned} onToggle={onTogglePin} />
      </InspectorSection>
      {looks.length ? (
        <InspectorSection title="Hand shapes">
          <PropGrid>
            {looks.map(({ h, options }) => {
              const g = goals[h];
              return (
                <Fragment key={h}>
                  <PropLabel own={Boolean(g?.look)}>{partName(h)}</PropLabel>
                  <Select
                    size="sm"
                    label={`${partName(h)} shape`}
                    value={g?.look ?? "default"}
                    onChange={(v) => onChange({ ...pose, [h]: { ...(g ?? {}), look: v } })}
                    options={[
                      { value: "default", label: "Open" },
                      ...options.map((l) => ({ value: l, label: title(l) })),
                    ]}
                  />
                </Fragment>
              );
            })}
          </PropGrid>
        </InspectorSection>
      ) : null}
      <InspectorSection title="More" defaultOpen={false}>
        <div className="grid gap-3">
          {lean !== null ? (
            <div>
              <p className="mb-1 text-xs text-muted">Lean</p>
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-2xs text-faint">Before</span>
                <Slider
                  label="Lean toward the pose before or after"
                  value={lean}
                  min={0}
                  max={1}
                  step={0.01}
                  onChange={(t) => onLean(t, true)}
                  onCommit={(t) => onLean(t, false)}
                  className="min-w-0 flex-1"
                />
                <span className="text-2xs text-faint">After</span>
              </div>
              <p className="mt-1.5 text-2xs text-faint">
                Sets this in-between part way from the pose before to the one after.
              </p>
            </div>
          ) : null}
          <div>
            <p className="mb-1 text-xs text-muted">Travel to next pose</p>
            {next ? (
              <SpacingPicker value={next.pose.spacing} seconds={gap} onChange={onTravel} />
            ) : (
              <p className="text-xs text-faint">This is the last pose.</p>
            )}
          </div>
        </div>
      </InspectorSection>
    </>
  );
}

function MoveSettings({
  move,
  commit,
}: {
  move: MoveFile;
  commit: (next: MoveFile, local?: boolean) => void;
}) {
  const kind = KIND_WORDS.find((k) => k.value === move.kind);
  return (
    <div className="grid gap-3">
      <Segmented
        size="sm"
        tone="accent"
        label="Kind of move"
        value={move.kind}
        onChange={(k) => commit({ ...move, kind: k })}
        options={KIND_WORDS.map((w) => ({ value: w.value, label: w.label }))}
        className="grid w-full grid-cols-3"
      />
      <p className="-mt-1.5 text-2xs text-faint">{kind?.hint}</p>
      <div className="flex items-start gap-3">
        <div className="grid gap-0.5">
          <span className="text-xs text-fg">Plays on top of another move</span>
          <span className="text-2xs text-faint">For breathing or a flinch</span>
        </div>
        <span className="ml-auto pt-0.5">
          <Switch
            label="Plays on top of another move"
            checked={Boolean(move.additive)}
            onChange={(on) => {
              const { additive: _a, ...rest } = move;
              commit(on ? { ...rest, additive: true } : rest);
            }}
          />
        </span>
      </div>
    </div>
  );
}

function MoveOverlay({
  api,
  rig,
  baked,
  arcs,
  editing,
  grabLive,
  handles,
  pinned,
  named,
  onDrag,
  onGrab,
  onTogglePin,
}: {
  api: StageApi;
  rig: Rig;
  baked: BakedMove | null;
  arcs: boolean;
  editing: boolean;
  /** Playing: a press near a handle where it is now picks it up (the handles are not drawn). */
  grabLive: boolean;
  handles: { name: string; joint: number; tip: boolean; body: boolean }[];
  pinned: (name: string) => boolean;
  named: (name: string) => boolean;
  onDrag: (name: string, p: Pt, local: boolean) => void;
  /** A handle is picked up (before the first drag); false: not here. */
  onGrab: () => boolean;
  onTogglePin: (name: string) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const local = (e: React.PointerEvent): Pt => {
    const r = svg.current?.getBoundingClientRect();
    return api.toRig(e.clientX - (r?.left ?? 0), e.clientY - (r?.top ?? 0));
  };
  const grab = (name: string) => (e: React.PointerEvent) => {
    if (e.altKey || !onGrab()) return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    dragging.current = name;
  };
  return (
    <svg
      ref={svg}
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label="Pose handles"
      onPointerDown={(e) => {
        if (!grabLive || e.button !== 0) return;
        const r = svg.current?.getBoundingClientRect();
        const x = e.clientX - (r?.left ?? 0);
        const y = e.clientY - (r?.top ?? 0);
        let best: string | null = null;
        let near = 12;
        for (const h of handles) {
          const [hx, hy] = api.toScreen(h.tip ? rig.tip(h.joint) : rig.origin(h.joint));
          const d = Math.hypot(hx - x, hy - y);
          if (d < near) {
            near = d;
            best = h.name;
          }
        }
        if (best) grab(best)(e);
      }}
      onPointerMove={(e) => {
        if (dragging.current && e.buttons === 1) onDrag(dragging.current, local(e), true);
      }}
      onPointerUp={(e) => {
        if (dragging.current) onDrag(dragging.current, local(e), false);
        dragging.current = null;
      }}
    >
      {arcs && baked
        ? [...baked.arcs]
            .filter(([n]) => /hand|foot|tip/.test(n))
            .map(([n, pts]) => (
              <polyline
                key={n}
                points={pts.map((p) => api.toScreen(p).join(",")).join(" ")}
                className={cn(
                  "pointer-events-none fill-none",
                  n.includes("tip") ? "stroke-iris" : "stroke-iris/45",
                )}
                strokeWidth={n.includes("tip") ? 2.25 : 1.5}
                strokeLinecap="round"
              />
            ))
        : null}
      {editing
        ? handles.map((h) => {
            const [x, y] = api.toScreen(h.tip ? rig.tip(h.joint) : rig.origin(h.joint));
            const pin = pinned(h.name);
            return (
              <g key={h.name}>
                {h.body ? (
                  <rect
                    x={x - 6}
                    y={y - 6}
                    width={12}
                    height={12}
                    rx={3}
                    className={cn(
                      "cursor-grab stroke-accent",
                      named(h.name) ? "fill-accent/60" : "fill-bg/60",
                    )}
                    strokeWidth={2}
                    onPointerDown={grab(h.name)}
                  >
                    <title>{`${partName(h.name)}: drag to shift or turn`}</title>
                  </rect>
                ) : (
                  <>
                    {pin ? (
                      <circle
                        cx={x}
                        cy={y}
                        r={12}
                        className="pointer-events-none fill-accent/15 stroke-accent/60"
                        strokeWidth={1}
                      />
                    ) : null}
                    {/* biome-ignore lint/a11y/noStaticElementInteractions: drag a handle; double-click pins it */}
                    <circle
                      cx={x}
                      cy={y}
                      r={7}
                      className={cn(
                        "cursor-grab",
                        pin
                          ? "fill-accent stroke-bg"
                          : named(h.name)
                            ? "fill-accent/60 stroke-accent"
                            : "fill-bg/60 stroke-accent",
                      )}
                      strokeWidth={2}
                      onPointerDown={grab(h.name)}
                      onDoubleClick={() => onTogglePin(h.name)}
                    >
                      <title>
                        {`${partName(h.name)}${pin ? " (pinned)" : ""}: drag to pose, double-click to ${pin ? "unpin" : "pin"}`}
                      </title>
                    </circle>
                  </>
                )}
              </g>
            );
          })
        : null}
    </svg>
  );
}

/** The poses between two selected ones (by frame), or null without a range. */
function selectedRange(
  poses: PoseFile[],
  a: number | null,
  b: number | null,
): { from: number; to: number; poses: number[] } | null {
  if (a === null || b === null || a === b) return null;
  const pa = poses[a]?.at ?? 0;
  const pb = poses[b]?.at ?? 0;
  const from = Math.min(pa, pb);
  const to = Math.max(pa, pb);
  const inside = poses.flatMap((p, i) => (p.at >= from && p.at <= to ? [i] : []));
  return {
    from,
    to,
    poses: inside.sort((x, y) => (poses[x]?.at ?? 0) - (poses[y]?.at ?? 0)),
  };
}

/** What is selected in a move, in words for the agent (doc 19: "frames 6–12 selected"). */
function selectionContext(
  poses: PoseFile[],
  range: { from: number; to: number; poses: number[] } | null,
  poseIndex: number | null,
  frame: number,
): string {
  const describe = (i: number) => {
    const p = poses[i];
    return p ? `${p.role ?? "pose"} at ${p.at}` : "";
  };
  const joints = (list: number[]) => {
    const names = new Set<string>();
    for (const i of list) for (const k of Object.keys(goalsOf(poses[i] ?? { at: 0 }))) names.add(k);
    return names.size ? `; joints posed there: ${[...names].join(", ")}` : "";
  };
  if (range) {
    return `frames ${range.from}–${range.to} (poses ${range.poses.map(describe).join(", ")})${joints(range.poses)}. Change only these frames.`;
  }
  if (poseIndex !== null && poses[poseIndex]) {
    return `pose ${poseIndex + 1} (${describe(poseIndex)})${joints([poseIndex])}`;
  }
  return `frame ${frame}`;
}

/** One follow or path a joint is in, with what it does when nothing keys it. */
interface RigAmount {
  field: AmountField;
  name: string;
  /** Unkeyed: the follow's own mix, or the path's start. */
  rest: number;
}

/** The follows and paths that move or use a joint (the move keys their amount). */
function rigAmounts(body: NonNullable<BodyKit["body"]>, joint: string): RigAmount[] {
  const out: RigAmount[] = [];
  for (const f of body.follows ?? [])
    if (f.joints.includes(joint) || f.target === joint)
      out.push({
        field: "follows",
        name: f.name,
        rest: typeof f.mix === "number" ? f.mix : (f.mix?.rotate ?? (f.mix ? 0 : 1)),
      });
  for (const p of body.paths ?? [])
    if (p.joints.includes(joint) || p.joint === joint)
      out.push({ field: "paths", name: p.name, rest: 0 });
  return out;
}

/**
 * The picked joint's follows and paths inside the move: how much a follow copies (0 lets go,
 * 1 copies, -1 mirrors a turn) and how far along its line a path is (0 to 1), keyed at this frame.
 */
function AmountSection({
  items,
  frame,
  amountOf,
  keyedAt,
  onKey,
  onUnkey,
}: {
  items: RigAmount[];
  frame: number;
  amountOf: (field: AmountField, name: string) => number | undefined;
  keyedAt: (field: AmountField, name: string) => boolean;
  onKey: (field: AmountField, name: string, value: number, local: boolean) => void;
  onUnkey: (field: AmountField, name: string) => void;
}) {
  if (!items.length) return null;
  const anyHere = items.some((i) => keyedAt(i.field, i.name));
  return (
    <InspectorSection
      title="Rig"
      actions={
        anyHere ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              for (const i of items) if (keyedAt(i.field, i.name)) onUnkey(i.field, i.name);
            }}
          >
            Remove key
          </Button>
        ) : null
      }
    >
      <p className="mb-2 text-2xs text-faint">Changes here are keyed at frame {pad2(frame)}</p>
      <PropGrid>
        {items.map((i) => {
          const value = amountOf(i.field, i.name) ?? i.rest;
          const follow = i.field === "follows";
          return (
            <Fragment key={`${i.field}:${i.name}`}>
              <PropLabel
                own={keyedAt(i.field, i.name)}
                title={
                  follow
                    ? `Follow ${i.name}: how much it copies (0 lets go, 1 copies, -1 mirrors a turn)`
                    : `Path ${i.name}: how far along its line (0 to 1)`
                }
              >
                {follow ? "Follow" : "Path"} · {i.name}
              </PropLabel>
              <div className="flex min-w-0 items-center gap-2">
                <Slider
                  label={i.name}
                  value={value}
                  min={follow ? -1 : 0}
                  max={1}
                  step={0.01}
                  onChange={(v) => onKey(i.field, i.name, v, true)}
                  onCommit={(v) => onKey(i.field, i.name, Math.round(v * 100) / 100, false)}
                  className="min-w-0 flex-1"
                />
                <span className="w-9 shrink-0 text-right font-mono text-2xs text-muted tabular-nums">
                  {value.toFixed(2)}
                </span>
              </div>
            </Fragment>
          );
        })}
      </PropGrid>
    </InspectorSection>
  );
}
