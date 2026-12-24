import type { BodyFile, BodyMesh } from "@daichi/runtime/rig";
import { meshJoints } from "@daichi/runtime/tools/anim";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { boxIn, Commentable, placeWords, type Surface, whereOn } from "@/comments";
import { dragRef, setRef, spotRef } from "@/data/attach";
import { rpc } from "@/data/core";
import { topics, useAnim, useProjectId } from "@/data/project";
import { useTopic } from "@/data/topics";
import { runJob } from "@/dock/ask";
import type { AnimState } from "@/generated/AnimState";
import type { FileVersions } from "@/generated/FileVersions";
import type { SceneMaster } from "@/generated/SceneMaster";
import {
  Button,
  ContextMenu,
  confirmDelete,
  EmptyState,
  IconButton,
  Input,
  Menu,
  type MenuItem,
  Resizable,
  SearchInput,
  Skeleton,
  Tooltip,
  VirtualList,
} from "@/kit";
import {
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCw,
  Sparkles,
  SquareDashed,
  Trash2,
} from "@/kit/icons";
import { fileUrl } from "@/lib/core";
import { useUndoKeys } from "@/lib/history";
import { loadImage } from "@/lib/image";
import { cn, useClickAway } from "@/lib/utils";
import {
  BACKDROPS,
  type Backdrop,
  type CanvasHandle,
  CanvasViewport,
  typing,
} from "../../shared/canvas/CanvasViewport";
import { type CharacterMode, ListSection, ModeSwitch, useSection } from "../animate/Studio";
import { partName as jointWords } from "../animate/words";
import { CharacterBar, WithBar } from "../bar";
import { useDraft, useDraftsUndo, usePending } from "../drafts";
import { OutfitPicker } from "../outfits/OutfitPicker";
import { useWornOutfits, wornIn } from "../outfits/worn";
import { PickPath, ViewSwitches } from "../rig/CanvasView";
import { useBodyEdits } from "../rig/useBody";
import {
  BendBar,
  BendOverlay,
  type BendView,
  type OutlineSettings,
  type WeightBrush,
} from "./Bend";
import { pixelAt } from "./eyedropper";
import { JointInspector, JointsOverlay, type RigTool, Standing } from "./Joints";
import {
  attachTo,
  copyPicture,
  JointTree,
  type JointTreeEdits,
  PicturePreview,
  PicturesTray,
  RenameField,
  uploadPictures,
} from "./JointTree";
import { addJoint, attachPieces, jointName, moveTip, type Rigging, subtree } from "./jointEdits";
import { litPiece, useJointView, useLitPiece } from "./jointView";
import {
  bendJoints,
  boneSegments,
  clearMesh,
  fillBends,
  meshSource,
  meshSources,
  pointCount,
  removePoints,
  setBendJoints,
  setMeshOf,
  withMesh,
  withOutline,
} from "./meshEdits";
import { type Drawing, OthersOverlay } from "./OthersOverlay";
import {
  addOther,
  cutBy,
  type OtherChange,
  type OtherKind,
  othersOf,
  removeOther,
  renameOther,
  updateOther,
} from "./others";
import { useQuickPicks } from "./quickPicks";
import {
  CanvasInspector,
  type LayerActions,
  LayersInspector,
  OtherInspector,
  PieceInspector,
  SceneInspector,
} from "./SceneInspector";
import {
  type BrushSettings,
  type BrushTool,
  isBrush,
  MAX_BRUSH,
  type PaintTool as Mode,
  type PaintControl,
  ScenePaint,
} from "./ScenePaint";
import { SceneTools, ToolPalette } from "./SceneTools";
import {
  BLENDS,
  boxOffset,
  type Change,
  canvasView,
  duplicatePieces,
  editInOutfit,
  editOnCanvas,
  flippedUpsideDown,
  inRect,
  isPlaced,
  mainPlacements,
  normalTurn,
  outfitView,
  type PieceBlend,
  partName,
  pasteNames,
  pastePieces,
  pieceRect,
  piecesIn,
  pieceTransform,
  renamePiece,
  reorder,
  type Scene,
  type ScenePiece,
  sceneJob,
  step,
  updatePiece,
  withChange,
} from "./scene";
import { useJointKeys, useRigEdits } from "./useRigEdits";

type Reference = "grey" | "colour" | "off";

/** Brush settings and colours, kept while Daichi is open. */
const paintKept: {
  brushes: Record<BrushTool, BrushSettings>;
  color: string;
  swatches: string[];
} = {
  brushes: {
    draw: { size: 12, hardness: 80, opacity: 100 },
    erase: { size: 24, hardness: 80, opacity: 100 },
    restore: { size: 24, hardness: 80, opacity: 100 },
  },
  color: "#1a1a1a",
  // A starting set of paint colours (picture data, not interface colours).
  swatches: [
    "#1a1a1a",
    "#ffffff",
    "#7a7a7a",
    "#c8443a",
    "#e08a3c",
    "#e8c547",
    "#5aa05a",
    "#3f7fc4",
    "#7b5cc4",
    "#c45c9a",
    "#8a5a3c",
    "#f2c9a0",
  ],
};
type Pt = [number, number];

/** Canvas settings kept while Daichi is open. */
const viewKept = { snap: true };
/** The Bend tool's view, weight brush and outline settings, kept between layers and visits. */
const bendKept: { view: BendView; brush: WeightBrush; outline: OutlineSettings } = {
  view: "points",
  brush: { mode: "add", size: 80, strength: 30 },
  outline: { detail: 5, padding: 2 },
};

/** A downscaled alpha map of a piece's picture, to pick pieces by what is drawn. */
interface HitMap {
  w: number;
  h: number;
  alpha: Uint8ClampedArray;
}

/**
 * Picture sizes and hit maps by picture URL (it carries the file's version), kept across visits:
 * opening the Scene again doesn't load and measure every piece again, and a redrawn picture gets
 * fresh ones.
 */
const sizes = new Map<string, Pt>();
const hitMaps = new Map<string, HitMap | null>();
/** A picture URL without its version → the URL its hit map was made from (older ones go). */
const hitLatest = new Map<string, string>();

function unversioned(src: string): string {
  const u = new URL(src);
  u.searchParams.delete("v");
  return u.href;
}

const float = "rounded-[var(--radius-card)] border border-line-2 bg-surface p-1 shadow-float";

/** Copied layers (Mod+C), kept across characters: which character they came from, and the layers. */
let clip: { from: string; pieces: ScenePiece[] } | null = null;

/**
 * A rigged character's rest pose and layers (doc 19): its scene, the pieces over the master
 * painting, with its joints and the pose every move starts from. The agent builds the scene; here the user moves,
 * sizes, turns, mirrors, orders, hides and locks pieces, and cuts, crops, draws on and erases a
 * piece's picture right where it sits; drags where each part bends (Joints, on the drawing); and
 * turns and shifts parts in the default pose (Turn, Shift, on the character standing). The tools
 * are on the canvas. The scene (`scene.json`) and the body (`body.json`) save together, and the
 * scene reaches the rig.
 */
export function SceneTab({ id, onMode }: { id: string; onMode: (mode: CharacterMode) => void }) {
  const anim = useAnim(id);
  if (!anim)
    return (
      <WithBar>
        <Skeleton lines={6} className="p-8" />
      </WithBar>
    );
  if (anim.sceneError) {
    return (
      <WithBar>
        <EmptyState title="scene.json can't be read">
          {anim.sceneError}. Fix the file, or ask the agent to fix it.
        </EmptyState>
      </WithBar>
    );
  }
  if (!anim.scene) {
    return (
      <WithBar>
        <EmptyState
          title="No scene yet"
          action={
            <Button variant="iris" icon={Sparkles} onClick={() => void runJob(sceneJob(id, null))}>
              Build the scene
            </Button>
          }
        >
          The agent plans the character's pieces over its master painting, gets each one drawn whole
          and places it here. Then you arrange and touch them up.
        </EmptyState>
      </WithBar>
    );
  }
  return <SceneEditor key={id} id={id} anim={anim} scene={anim.scene} onMode={onMode} />;
}

function SceneEditor({
  id,
  anim,
  scene: server,
  onMode,
}: {
  id: string;
  anim: AnimState;
  scene: Scene;
  onMode: (mode: CharacterMode) => void;
}) {
  const project = useProjectId();
  const dir = `.daichi/characters/${id}`;
  const url = useCallback(
    (rel: string) => (project ? fileUrl(project, `${dir}/${rel}`) : ""),
    [project, dir],
  );

  // ── document, history and saving (written on Save) ─────────────────────
  const write = useCallback(
    async (scene: Scene) => {
      if (project) await rpc("anim.scene.save", { project, id, scene });
    },
    [project, id],
  );
  const h = useDraft<Scene>(`${project}/${id}/scene`, server, write);
  const doc = h.present;
  /** The canvas size: the scene's own, else the body's (the user can change it). */
  const size: Pt = doc.canvas ?? (anim.body as BodyFile | null)?.canvas ?? [1024, 1024];
  const present = useRef(doc);
  present.current = doc;
  /** The master canvas shown: `null` is the main one, which the rig uses. */
  const [canvasName, setCanvasName] = useState<string | null>(null);
  const master = canvasName === null ? undefined : doc.masters?.find((m) => m.name === canvasName);
  const onCanvas = master ? master.name : null;
  /** The joints and default pose, from the body's draft (saved with the scene). */
  const bodyEdits = useBodyEdits(id);
  const body = bodyEdits.present;
  const bodyNow = useRef(body);
  bodyNow.current = body;
  /** Every outfit: the scene's, then ones the body has from drawn parts. */
  const outfits = useMemo(
    () => [
      ...new Set([
        ...(doc.outfits ?? []).map((o) => o.name),
        ...(body?.outfits ?? []).map((o) => o.name),
      ]),
    ],
    [doc.outfits, body?.outfits],
  );
  /** The outfits worn here and in Animate (none: the base look), top to bottom. */
  const [wornAll, setWorn] = useWornOutfits(id);
  const worn = useMemo(() => wornIn(outfits, wornAll), [outfits, wornAll]);
  /** The outfit edits go to: the last worn, on top of the others (`null`: the base look). */
  const outfit = worn.at(-1) ?? null;
  /** The worn outfits' looks from drawn parts the scene doesn't hold yet (a later one wins). */
  const drawn = useMemo(() => {
    const out: Record<string, string> = {};
    for (const name of worn) {
      const looks = body?.outfits?.find((o) => o.name === name)?.looks ?? {};
      for (const [k, v] of Object.entries(looks)) if (v.includes("/")) out[k] = v;
    }
    return out;
  }, [body?.outfits, worn]);
  /** The scene as the worn outfits and the shown canvas arrange it (the same layers on every canvas). */
  const scene = useMemo(
    () => canvasView(outfitView(doc, worn, drawn, size), onCanvas),
    [doc, worn, drawn, size, onCanvas],
  );
  const shown = useRef(scene);
  shown.current = scene;

  const inView = (fn: (s: Scene) => Scene) => (s: Scene) =>
    editInOutfit(s, worn, (v) => editOnCanvas(v, onCanvas, fn), drawn, size);
  const edit = (fn: (s: Scene) => Scene) => h.record(inView(fn));
  const live = (fn: (s: Scene) => Scene) => h.preview(inView(fn));

  const addOutfit = (name: string) => {
    if (outfits.includes(name)) return;
    h.record((s) => ({ ...s, outfits: [...(s.outfits ?? []), { name }] }));
    bodyEdits.record((b) => (b ? { ...b, outfits: [...(b.outfits ?? []), { name }] } : b));
    setWorn([name]);
    setSelected([]);
  };
  const removeOutfit = (name: string) => {
    h.record((s) =>
      withChange(
        { ...s, pieces: s.pieces.filter((p) => p.outfit !== name) },
        { outfits: s.outfits?.filter((o) => o.name !== name) },
      ),
    );
    bodyEdits.record((b) => {
      if (!b) return b;
      const { outfits: had, ...rest } = b;
      const left = (had ?? []).filter((o) => o.name !== name);
      const pieces = b.pieces.filter((p) => p.outfit !== name);
      return left.length ? { ...rest, pieces, outfits: left } : { ...rest, pieces };
    });
    setWorn(worn.filter((o) => o !== name));
  };
  const settle = h.settle;

  // ── view state ───────────────────────────────────────────────────────────
  const canvas = useRef<CanvasHandle>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [reference, setReference] = useState<Reference>("grey");
  const [backdrop, setBackdrop] = useState<Backdrop>("panel");
  /** The Reference (the bottom layer) is picked: the inspector shows how it is shown. */
  const [referencePicked, setReferencePicked] = useState(false);
  /** How strongly the Reference shows, 0–100. */
  const [fade, setFade] = useState(45);
  const files = useTopic<FileVersions>(project ? topics.part(project, "files") : null);
  /** A piece picture's URL at its file's current version (keys sizes and hit maps). */
  const src = (rel: string): string => {
    const u = new URL(url(rel));
    const v = files?.versions[`${dir}/${rel}`];
    if (v) u.searchParams.set("v", String(v));
    return u.href;
  };
  const [natural, setNatural] = useState<Record<string, Pt>>(() => {
    const out: Record<string, Pt> = {};
    for (const p of scene.pieces) {
      if (!p.image || !project) continue;
      const n = sizes.get(new URL(url(p.image)).href);
      if (n) out[p.image] = n;
    }
    return out;
  });
  // Sizes found as pictures load, applied once per frame (not once per picture).
  const sizeQueue = useRef<Record<string, Pt>>({});
  const sizeFrame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(sizeFrame.current), []);
  const noteSize = (rel: string, from: string, n: Pt) => {
    sizes.set(from, n);
    sizeQueue.current[rel] = n;
    if (sizeFrame.current) return;
    sizeFrame.current = requestAnimationFrame(() => {
      sizeFrame.current = 0;
      const q = sizeQueue.current;
      sizeQueue.current = {};
      setNatural((x) => {
        const changed = Object.entries(q).some(
          ([k, v]) => x[k]?.[0] !== v[0] || x[k]?.[1] !== v[1],
        );
        return changed ? { ...x, ...q } : x;
      });
    });
  };

  /** The picture tool open on the selected piece (its picture edited right on the canvas). */
  const [mode, setMode] = useState<Mode | null>(null);
  /** The joint tool on (none: the layer and picture tools), the joint it works on, and whether a
   * turned or shifted joint's children stay where they are. */
  const [rigTool, setRigTool] = useState<RigTool | null>(null);
  const [joint, pickJoint] = useState<string | null>(null);
  const pickedJoint = joint && body?.joints.some((j) => j.name === joint) ? joint : null;
  /** The joint whose name is being typed in the list. */
  const [renamingJoint, setRenamingJoint] = useState<string | null>(null);
  /** The Bend tool: the picked layer's mesh (Points) or its joints' pull (Weights). */
  const [bending, setBending] = useState(false);
  /** The picked hit box, mask or point (edited with the Joints tool). */
  const [other, setOther] = useState<string | null>(null);
  /** A new hit box or mask being clicked out on the canvas. */
  const [drawing, setDrawing] = useState<(Drawing & { joint: string; from?: string }) | null>(null);
  const [bendView, setBendViewRaw] = useState(bendKept.view);
  const setBendView = (v: BendView) => {
    bendKept.view = v;
    setBendViewRaw(v);
  };
  const [bendPoints, setBendPoints] = useState<number[]>([]);
  const [weightBrush, setWeightBrush] = useState(bendKept.brush);
  const changeBrush = (change: Partial<WeightBrush>) =>
    setWeightBrush((b) => {
      bendKept.brush = { ...b, ...change };
      return bendKept.brush;
    });
  const [outline, setOutline] = useState(bendKept.outline);
  const [weightJointRaw, setWeightJoint] = useState<string | null>(null);
  /** P: the next click on a joint is the one the picked joint hangs from. */
  const [parenting, setParenting] = useState(false);
  /** A layer to rename in the layers list (F2), with a count so the same one asks again. */
  const [renameAsk, setRenameAsk] = useState<{ name: string; n: number } | null>(null);
  /** A box being dragged on empty canvas to pick the layers it touches (canvas pixels). */
  const [marquee, setMarquee] = useState<{ from: Pt; to: Pt } | null>(null);
  /** Layer drags land on whole pixels. */
  const [snap, setSnapRaw] = useState(viewKept.snap);
  const setSnap = (on: boolean) => {
    viewKept.snap = on;
    setSnapRaw(on);
  };
  const px = (v: number) => (snap ? Math.round(v) : Math.round(v * 100) / 100);
  const jointView = useJointView(id);
  /** The canvas switches, as the joint overlay takes them. */
  const boneView = {
    bones: jointView.shows("bones"),
    pick: jointView.picks("bones"),
    names: jointView.names,
  };
  /** The open picture, to keep (or drop) it when another layer is picked. */
  const control = useRef<PaintControl | null>(null);
  /** How many steps the open picture can take back and redo. */
  const [history, setHistory] = useState<[number, number]>([0, 0]);
  /** Each brush tool's settings, kept between layers and visits. */
  const [brushes, setBrushes] = useState(paintKept.brushes);
  const [color, setColorRaw] = useState(paintKept.color);
  const [swatches, setSwatches] = useState(paintKept.swatches);
  const setBrush = (t: BrushTool, change: Partial<BrushSettings>) =>
    setBrushes((b) => {
      const next = { ...b, [t]: { ...b[t], ...change } };
      paintKept.brushes = next;
      return next;
    });
  /** The eyedropper: the next press on the canvas takes the colour there (brush only). */
  const [picking, setPicking] = useState(false);
  const eyedrop = picking && mode === "draw";
  /** The colour under the eyedropper now. */
  const [sample, setSample] = useState<string | null>(null);
  const sampling = useRef(0);
  // The eyedropper ends with its pick, with Esc, and with the brush.
  useEffect(() => {
    if (eyedrop) return;
    sampling.current++;
    setPicking(false);
    setSample(null);
  }, [eyedrop]);
  /** `live`: a pick still in progress. A colour chosen joins the swatches, the newest first. */
  const setColor = (c: string, live = false) => {
    setColorRaw(c);
    paintKept.color = c;
    if (live) return;
    setSwatches((list) => {
      if (list.includes(c)) return list;
      const next = [c, ...list].slice(0, 16);
      paintKept.swatches = next;
      return next;
    });
  };
  /** A part just added, to crop once its picture's size is known. */
  const [cropNext, setCropNext] = useState<string | null>(null);
  /** The canvas, in scene pixels: a comment drawn on it names the pieces there (doc 32). */
  const board = useRef<HTMLDivElement>(null);
  const commentOn: Surface = {
    label: `${id}'s scene`,
    key: `rig:${id}${onCanvas ? `:${onCanvas}` : ""}`,
    resolve: (box) => {
      const b = board.current ? boxIn(board.current, size, box) : null;
      const pieces = b ? piecesIn(scene, natural, b, 6) : [];
      return {
        what: pieces.length
          ? `${pieces.slice(0, 2).join(", ")} in ${id}'s scene`
          : `${b ? placeWords(b, size) : "beside"} ${id}'s scene`,
        detail: [
          `The rig scene of \`character:${id}\`: \`.daichi/characters/${id}/scene.json\` (\`daichi anim scene ${id}\` shows it).`,
          b ? `Where: ${whereOn(b, size)}.` : "Where: beside the canvas, not on it.",
          pieces.length ? `Pieces there, top first: ${pieces.join(", ")}.` : "No piece under it.",
        ],
        refs: [`character:${id}`],
      };
    },
  };

  const byName = useMemo(() => new Map(scene.pieces.map((p) => [p.name, p])), [scene.pieces]);
  const first = selected[0] ? byName.get(selected[0]) : undefined;
  const firstSize = first?.image ? natural[first.image] : undefined;
  /** The picked layer in the body (its joints and mesh), once it is there (after Save). */
  const bodyPiece =
    first && selected.length === 1 ? body?.pieces.find((p) => p.name === first.name) : undefined;
  /** The piece whose mesh it uses: the one it shares (`meshOf`), else itself. */
  const meshPiece = bodyPiece && body ? meshSource(body, bodyPiece) : undefined;
  const bendList = meshPiece ? bendJoints(meshPiece) : [];
  /** Its mesh: bendy pieces have one (over its joints, or a dangle it rides), or share one. */
  const bendMesh = meshPiece?.mesh;
  /** The joints whose pull can be painted: those it bends with, and any its mesh still has. */
  const weightList = [...new Set([...bendList, ...(bendMesh ? meshJoints(bendMesh) : [])])];
  const weightJoint =
    weightJointRaw && weightList.includes(weightJointRaw)
      ? weightJointRaw
      : (weightList[0] ?? null);
  // Picked mesh points belong to their layer; the Bend tool needs one placed layer.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new layer lets the points go
  useEffect(() => setBendPoints([]), [first?.name]);
  useEffect(() => {
    if (bending && !(first && isPlaced(first) && selected.length === 1)) setBending(false);
  }, [bending, first, selected.length]);
  // Mod+Z and the top bar's undo: the open picture's strokes first, then the scene and the joints
  // as one list (the latest edit to either goes back first; a joint renamed everywhere is one step).
  const sceneKey = `${project}/${id}/scene`;
  const bodyKey = `${project}/${id}/body`;
  const both = useDraftsUndo([sceneKey, bodyKey]);
  useUndoKeys(
    mode
      ? {
          undo: () => (history[0] ? control.current?.undo() : both.undo()),
          redo: () => (history[1] ? control.current?.redo() : both.redo()),
          canUndo: history[0] > 0 || both.canUndo,
          canRedo: history[1] > 0 || both.canRedo,
        }
      : both,
  );
  // Strokes not kept yet count as unsaved: Save (top right) keeps the picture first.
  usePending(
    `${project}/${id}/picture`,
    mode && history[0] > 0 ? () => control.current?.done() ?? Promise.resolve() : null,
  );

  // Selection follows the pieces that still exist.
  useEffect(() => {
    setSelected((s) => (s.every((n) => byName.has(n)) ? s : s.filter((n) => byName.has(n))));
  }, [byName]);

  // A picture tool ends when its piece goes.
  useEffect(() => {
    if (mode && !first) setMode(null);
  }, [mode, first]);

  // Alpha maps for picking (best effort: without them, a piece's box picks it).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `src` follows `url` and `files`
  useEffect(() => {
    for (const p of scene.pieces) {
      if (!p.image) continue;
      const from = src(p.image);
      if (hitMaps.has(from)) continue;
      const base = unversioned(from);
      const old = hitLatest.get(base);
      if (old && old !== from) hitMaps.delete(old);
      hitLatest.set(base, from);
      hitMaps.set(from, null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = from;
      // Decoded off the main thread, then shrunk to a small alpha map.
      img
        .decode()
        .then(() => {
          const k = Math.min(1, 128 / Math.max(img.naturalWidth, img.naturalHeight));
          const w = Math.max(1, Math.round(img.naturalWidth * k));
          const hh = Math.max(1, Math.round(img.naturalHeight * k));
          const c = document.createElement("canvas");
          c.width = w;
          c.height = hh;
          const ctx = c.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, w, hh);
          const data = ctx.getImageData(0, 0, w, hh).data;
          const alpha = new Uint8ClampedArray(w * hh);
          for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3] ?? 0;
          if (hitMaps.has(from)) hitMaps.set(from, { w, h: hh, alpha });
        })
        .catch(() => {
          // Not loaded, or a tainted canvas: boxes pick.
        });
    }
  }, [scene.pieces, url, files]);

  const visible = (p: ScenePiece) => !p.hidden && jointView.shows("pictures");

  /** The top piece drawn at a canvas point (locked pieces are skipped). */
  const pick = (x: number, y: number): ScenePiece | undefined => {
    for (let i = scene.pieces.length - 1; i >= 0; i--) {
      const p = scene.pieces[i];
      if (!p || !isPlaced(p) || !visible(p) || p.locked) continue;
      const n = natural[p.image];
      if (!n) continue;
      const at = inRect(pieceRect(p, n), x, y);
      if (!at) continue;
      const m = hitMaps.get(src(p.image));
      if (!m) return p;
      const ix = Math.min(m.w - 1, Math.floor(at.u * m.w));
      const iy = Math.min(m.h - 1, Math.floor(at.v * m.h));
      if ((m.alpha[iy * m.w + ix] ?? 0) > 24) return p;
    }
    return undefined;
  };

  /** Whether a piece has drawn pixels inside a canvas box (its frame alone isn't enough). */
  const drawnIn = (p: ScenePiece, box: { x: number; y: number; w: number; h: number }) => {
    if (!p.image) return false;
    const n = natural[p.image];
    const m = hitMaps.get(src(p.image));
    if (!n || !m) return true;
    const r = pieceRect(p, n);
    for (let iy = 0; iy < m.h; iy++)
      for (let ix = 0; ix < m.w; ix++) {
        if ((m.alpha[iy * m.w + ix] ?? 0) <= 24) continue;
        const [ox, oy] = boxOffset(
          r,
          ((ix + 0.5) / m.w - 0.5) * r.w,
          ((iy + 0.5) / m.h - 0.5) * r.h,
        );
        const x = r.x + ox;
        const y = r.y + oy;
        if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return true;
      }
    return false;
  };

  /**
   * The colour drawn at a canvas point: the top piece there (the open picture as painted so far,
   * `open`), else the master painting in its own colours.
   */
  const colourAt = async (x: number, y: number, open: HTMLCanvasElement) => {
    for (let i = scene.pieces.length - 1; i >= 0; i--) {
      const p = scene.pieces[i];
      if (!p || !isPlaced(p) || !visible(p)) continue;
      const n = natural[p.image];
      const at = n ? inRect(pieceRect(p, n), x, y) : null;
      if (!at) continue;
      const hex = await pixelAt(p.name === first?.name ? open : src(p.image), at.u, at.v);
      if (hex) return hex;
    }
    return reference === "off" ? null : pixelAt(refUrl, x / size[0], y / size[1]);
  };
  /** The eyedropper moved to a canvas point (`null`: off the canvas), or (`take`) picked there. */
  const eyedropAt = (at: Pt | null, open: HTMLCanvasElement | null, take = false) => {
    const turn = ++sampling.current;
    if (take) setPicking(false);
    if (!at || !open) return setSample(null);
    void colourAt(at[0], at[1], open).then((hex) => {
      if (take) {
        if (hex) setColor(hex);
        else toast("Nothing is drawn there.");
      } else if (turn === sampling.current) setSample(hex);
    });
  };

  const shownPlacement = (p: ScenePiece) => ({ x: p.x ?? 0, y: p.y ?? 0, rotate: p.rotate ?? 0 });

  // ── actions ──────────────────────────────────────────────────────────────
  const selectPiece = (name: string, add: boolean) => {
    if (mode) return;
    setSelected((s) =>
      add ? (s.includes(name) ? s.filter((n) => n !== name) : [...s, name]) : [name],
    );
  };

  /** Changes every selected piece that isn't locked. */
  const eachSelected = (fn: (p: ScenePiece) => Change<ScenePiece>) =>
    edit((s) =>
      selected.reduce((acc, n) => {
        const p = acc.pieces.find((q) => q.name === n);
        return p && !p.locked ? updatePiece(acc, n, fn(p)) : acc;
      }, s),
    );

  const removeSelected = async () => {
    if (!selected.length) return;
    const title =
      selected.length === 1 ? `Delete ${selected[0]}?` : `Delete ${selected.length} pieces?`;
    if (!(await confirmDelete({ title }))) return;
    const gone = new Set(selected);
    edit((s) => ({ ...s, pieces: s.pieces.filter((p) => !gone.has(p.name)) }));
    setSelected([]);
  };

  /** The joint the rig has a piece on (it guesses from the name when the scene doesn't say). */
  const rigJoint = (name: string) => body?.pieces.find((b) => b.name === name)?.joint;
  const jointOf = (p: ScenePiece) => p.joint ?? rigJoint(p.name);
  /** The one picked layer, whose place in the rig shows along the canvas bottom. */
  const pathLayer = selected.length === 1 ? byName.get(selected[0] ?? "") : undefined;
  const others = useMemo(() => (body ? othersOf(body) : []), [body]);
  const cuts = useMemo(() => (body ? cutBy(body) : undefined), [body]);
  const otherItem = other ? others.find((o) => o.name === other) : undefined;
  // A joint picked lets the hit box, mask or point go; so does leaving the joint tools.
  useEffect(() => {
    if (pickedJoint) setOther(null);
  }, [pickedJoint]);
  useEffect(() => {
    if (rigTool !== "joints") {
      setOther(null);
      setDrawing(null);
    }
  }, [rigTool]);

  /** Makes a piece move with a joint; a picture not on the canvas yet is placed on that joint. */
  const attach = (name: string, joint: string) => {
    const at = body?.joints.find((j) => j.name === joint)?.at;
    edit((s) => attachTo(s, name, joint, at));
    choose([name]);
  };

  /** A picture not on the canvas yet, dropped there. */
  const placeAt = (name: string, at: Pt) => {
    const p = present.current.pieces.find((q) => q.name === name);
    if (!p?.image || isPlaced(p)) return;
    edit((s) => updatePiece(s, name, { x: at[0], y: at[1] }));
    choose([name]);
  };

  /** Dropped image files become pictures of the character (placed at `at` when dropped there). */
  const addPictures = async (files: File[], at?: Pt) => {
    if (!project) return;
    const taken = present.current.pieces.map((p) => p.name);
    const added = await uploadPictures(project, id, files, taken, at);
    if (!added.length) return;
    edit((s) => ({ ...s, pieces: [...s.pieces, ...added] }));
    if (at) choose(added.map((p) => p.name));
  };

  /** Copies the selected layers, each just in front of its original, and picks the copies. */
  const duplicateSelected = () => {
    if (!selected.length) return;
    let added: string[] = [];
    edit((s) => {
      // Names of every outfit's layers count, not just the ones shown.
      const taken = present.current.pieces.map((p) => p.name);
      const r = duplicatePieces(s, selected, rigJoint, taken);
      added = r.added;
      return r.scene;
    });
    setSelected(added);
  };

  /** Mod+C: remembers the picked layers (with the joint each moves with) to paste anywhere. */
  const copySelected = () => {
    const pieces = present.current.pieces
      .filter((p) => selected.includes(p.name))
      .map((p) => withChange(p, { joint: jointOf(p) }));
    if (!pieces.length) return;
    clip = { from: id, pieces };
    toast(pieces.length === 1 ? "Copied 1 layer" : `Copied ${pieces.length} layers`);
  };

  /** Mod+V: the copied layers, in front of the rest (their pictures come along from another character). */
  const pasteClip = async () => {
    const got = clip;
    if (!got) return toast("Nothing copied yet.");
    if (!project) return;
    const names = pasteNames(
      got.pieces,
      present.current.pieces.map((p) => p.name),
    );
    let images: (string | undefined)[] = [];
    if (got.from !== id) {
      try {
        images = await Promise.all(
          got.pieces.map((p, i) =>
            p.image ? copyPicture(project, got.from, p.image, id, names[i] ?? p.name) : undefined,
          ),
        );
      } catch (e) {
        return toast.error(`Pasting failed: ${(e as Error).message}`);
      }
    }
    const joints = body?.joints.map((j) => j.name) ?? [];
    edit((s) => pastePieces(s, got.pieces, names, joints, images));
    choose(names);
  };

  /** Every picked layer's blend, in one step (`undefined`: normal). */
  const setBlend = (blend: PieceBlend | undefined) => {
    const names = selected;
    edit((s) => names.reduce((acc, n) => updatePiece(acc, n, { blend }), s));
  };

  /** Renames a layer everywhere the scene names it (every canvas and outfit). */
  const renameLayer = (from: string, typed: string) => {
    const to = partName(
      typed,
      present.current.pieces.map((p) => p.name).filter((n) => n !== from),
    );
    if (to === from) return;
    h.record((s) => renamePiece(s, from, to, rigJoint(from)));
    setSelected((sel) => sel.map((n) => (n === from ? to : n)));
  };

  const nudge = (dx: number, dy: number) =>
    eachSelected((p) => (isPlaced(p) ? { x: px(p.x + dx), y: px(p.y + dy) } : {}));

  const turn = (by: number) =>
    eachSelected((p) => ({
      rotate: normalTurn((p.rotate ?? 0) + by) || undefined,
    }));

  /** A new body part: the whole master, over it, to crop down to the part. */
  const addPart = async (typed: string) => {
    const ref = server.reference ?? "master.png";
    try {
      const img = await loadImage(url(ref));
      const n: Pt = [img.naturalWidth, img.naturalHeight];
      setNatural((x) => ({ ...x, [ref]: n }));
      const name = partName(
        typed,
        present.current.pieces.map((p) => p.name),
      );
      const piece: ScenePiece = {
        name,
        make: "cut",
        image: ref,
        x: size[0] / 2,
        y: size[1] / 2,
        scale: Math.round((size[0] / n[0]) * 1000) / 1000,
      };
      edit((s) => ({ ...s, pieces: [...s.pieces, piece] }));
      endMode();
      setSelected([name]);
      setCropNext(name);
    } catch (e) {
      toast.error(`The master can't be loaded: ${(e as Error).message}`);
    }
  };

  useEffect(() => {
    if (!cropNext || first?.name !== cropNext || !firstSize) return;
    setCropNext(null);
    setMode("cut");
  }, [cropNext, first?.name, firstSize]);

  // ── picture tools ────────────────────────────────────────────────────────
  const startMode = (m: Mode) => {
    setRigTool(null);
    setBending(false);
    if (!first) {
      // Cutting with nothing picked cuts a new layer out of the Reference.
      if (m === "cut") void addPart("part");
      else toast("Pick a layer first.");
      return;
    }
    if (!isPlaced(first) || !firstSize || first.locked) return;
    if (onCanvas) {
      toast("Pictures are edited on the main canvas: every canvas shares them.");
      return;
    }
    // Another tool on the open picture keeps its changes.
    if (!mode) {
      setSelected([first.name]);
      setHistory([0, 0]);
    }
    setMode(m);
  };

  const endMode = () => {
    setMode(null);
    setHistory([0, 0]);
  };

  /** Keeps the open picture (as Enter does), back to moving layers. */
  const finishEdit = async () => {
    if (!control.current || (await control.current.done())) endMode();
  };

  /** Picks layers (the joint is let go); an open picture is kept first. */
  const choose = (names: string[]) => {
    setReferencePicked(false);
    setRigTool(null);
    if (names.length) pickJoint(null);
    if (!mode) setSelected(names);
    else void finishEdit().then(() => setSelected(names));
  };

  // ── joints ───────────────────────────────────────────────────────────────
  /** A joint tool: the open picture is kept first, and joints are on the main canvas (the one the
   * rig uses). Picked layers stay picked: the next joint drawn takes them. */
  const startRigTool = async (t: RigTool) => {
    if (mode && control.current && !(await control.current.done())) return;
    endMode();
    setReferencePicked(false);
    setCanvasName(null);
    setParenting(false);
    setBending(false);
    setRigTool(t);
    // With a layer picked, the tool opens on the joint it moves with.
    if (!pickedJoint && first && selected.length === 1) pickJoint(jointOf(first) ?? null);
  };

  // ── bend ─────────────────────────────────────────────────────────────────
  /** What the Bend tool says when there is no mesh to edit yet. */
  const bendHint = !bodyPiece
    ? "Save first: the layer joins the character on Save"
    : bendList.length < 2 && !bendMesh
      ? "It moves stiff with one joint: add a joint under Bend (right) to bend it"
      : !bendMesh
        ? "No mesh yet: Make mesh (right) draws one"
        : null;
  /** The Bend tool on the picked layer (on the main canvas: the one the rig uses). */
  const startBend = async () => {
    if (mode && control.current && !(await control.current.done())) return;
    endMode();
    setRigTool(null);
    setParenting(false);
    setReferencePicked(false);
    setCanvasName(null);
    setBending(true);
  };
  /** The picked layer's new mesh (the shared one, when it shares); `local`: a drag still going. */
  const setMesh = (next: BodyMesh, local: boolean) => {
    const b = bodyNow.current;
    if (b && meshPiece) bodyEdits.commit(withMesh(b, meshPiece.name, next), { local });
  };
  /** Auto: the engine makes the mesh again from the picture. */
  const autoMesh = () => {
    const b = bodyNow.current;
    if (!b || !meshPiece) return;
    setBendPoints([]);
    bodyEdits.commitRemeshed(clearMesh(b, meshPiece.name));
  };
  /** Outline from picture: the mesh it started from, what it shows now, and the latest trace asked. */
  const outlining = useRef<{ base: BodyMesh; shown: BodyMesh | null; ask: number } | null>(null);
  const traceOutline = async (settings: OutlineSettings) => {
    bendKept.outline = settings;
    setOutline(settings);
    if (!project || !meshPiece || !bendMesh) return;
    const run = outlining.current ?? { base: bendMesh, shown: null, ask: 0 };
    outlining.current = run;
    const ask = ++run.ask;
    const traced = await rpc("anim.outline", {
      project,
      id,
      image: meshPiece.image,
      ...(meshPiece.box ? { box: meshPiece.box } : {}),
      ...settings,
    }).catch((e: unknown) => {
      toast(`Couldn't trace the picture: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    });
    if (!traced || outlining.current !== run || ask !== run.ask) return;
    const next = withOutline(run.base, traced);
    if (!next) return toast("The picture's outline came out too small to use.");
    run.shown = next;
    setBendPoints([]);
    setMesh(next, true);
  };
  /** The outline box closed: what it shows is kept, as one undo step. */
  const endOutline = () => {
    const run = outlining.current;
    outlining.current = null;
    if (run?.shown) setMesh(run.shown, false);
  };
  /** Add points where it bends: inside points along the joints its mesh bends with. */
  const fillMesh = () => {
    const b = bodyNow.current;
    if (!b || !bendMesh) return;
    const next = fillBends(bendMesh, boneSegments(b, bendList));
    if (!next) return toast("No room for more points along its joints.");
    setBendPoints([]);
    setMesh(next, false);
  };
  /** The picked layer uses another layer's mesh (null: its own again). */
  const shareMesh = (from: string | null) => {
    const b = bodyNow.current;
    if (!b || !bodyPiece) return;
    setBendPoints([]);
    bodyEdits.commitRemeshed(setMeshOf(b, bodyPiece.name, from));
  };
  const removeBendPoints = () => {
    if (!bendMesh || !bendPoints.length) return;
    const next = removePoints(bendMesh, bendPoints);
    if (!next) {
      toast("The outline needs three points at least.");
      return;
    }
    setMesh(next, false);
    setBendPoints([]);
  };
  /** The joints the picked layer bends with (one: stiff); the engine meshes it again. */
  const setBendList = (joints: string[]) => {
    const b = bodyNow.current;
    if (b && bodyPiece) bodyEdits.commitRemeshed(setBendJoints(b, bodyPiece.name, joints));
  };

  // ── joint edits (body, scene and every move, as one undo step) ──────────
  const rig = useRigEdits(id, joint, pickJoint);
  useJointKeys(rigTool ? pickedJoint : null, rig.duplicate, setRenamingJoint);
  const { rigging, applyRig } = rig;

  /** A joint drawn on empty canvas: it hangs from the picked one and takes the picked layers. */
  const createJoint = (at: Pt, tip: Pt, keepParent: boolean) => {
    const r = rigging();
    if (!r) return;
    const parent = pickedJoint ?? r.body.joints[0]?.name;
    const layers = selected.filter((n) => byName.has(n));
    const name = jointName(
      layers[0] ?? "joint",
      r.body.joints.map((j) => j.name),
    );
    const long = Math.hypot(tip[0] - at[0], tip[1] - at[1]) >= 1;
    let next: Rigging = {
      ...r,
      body: addJoint(r.body, { name, ...(parent ? { parent } : {}), at, ...(long ? { tip } : {}) }),
    };
    if (layers.length) next = attachPieces(next, layers, name);
    applyRig(r, next, layers.length > 0);
    if (layers.length) setSelected([]);
    if (!keepParent || !pickedJoint) pickJoint(name);
  };

  /** Picks the layers on a joint and every joint below it. */
  const selectLayersOf = (name: string) => {
    const under = new Set(subtree(body?.joints ?? [], name));
    choose(
      scene.pieces
        .filter((p) => {
          const j = jointOf(p);
          return isPlaced(p) && j !== undefined && under.has(j);
        })
        .map((p) => p.name),
    );
  };

  /** A joint picked in the list: the Joints tool comes on to work on it. */
  const pickFromTree = (names: string[]) => {
    const name = names[0] ?? null;
    pickJoint(name);
    if (name && !rigTool) void startRigTool("joints");
  };

  useQuickPicks(
    id,
    pickedJoint ? [pickedJoint] : [],
    (names) => pickFromTree(names),
    (name) => Boolean(bodyNow.current?.joints.some((j) => j.name === name)),
  );

  const treeEdits: JointTreeEdits = {
    onRename: rig.rename,
    onRenameAll: rig.renameAll,
    onDuplicate: rig.duplicate,
    onDelete: rig.remove,
    onSplit: rig.split,
    onParent: rig.parent,
    onSelectLayers: selectLayersOf,
    onColor: rig.recolor,
  };

  // ── hit boxes, masks and points ─────────────────────────────────────────
  /** Picks a hit box, mask or point (with the Joints tool, where they are edited). */
  const pickOther = async (name: string) => {
    if (rigTool !== "joints") await startRigTool("joints");
    pickJoint(null);
    setOther(name);
  };
  /** A new point at the joint's tip, facing along it; a new hit box or mask is clicked out. */
  const newOther = async (kind: OtherKind, jointName: string, piece?: string) => {
    if (rigTool !== "joints") await startRigTool("joints");
    const r = rig.rigging();
    const j = r?.body.joints.find((x) => x.name === jointName);
    if (!r || !j) return;
    if (kind !== "point") {
      pickJoint(null);
      setOther(null);
      setDrawing({ kind, joint: jointName, ...(piece ? { from: piece } : {}) });
      return;
    }
    const at = j.tip ?? j.at;
    const rotate = j.tip
      ? Math.round((Math.atan2(-(j.tip[1] - j.at[1]), j.tip[0] - j.at[0]) * 180) / Math.PI)
      : 0;
    const out = addOther(r.body, {
      kind: "point",
      name: `${jointName}_point`,
      joint: jointName,
      at,
      rotate,
    });
    applyRig(r, { ...r, body: out.body }, false);
    pickJoint(null);
    setOther(out.name);
  };
  const finishDrawing = (polygon: Pt[] | null) => {
    const d = drawing;
    setDrawing(null);
    const r = rig.rigging();
    if (!d || !polygon || !r) return;
    const out =
      d.kind === "mask"
        ? addOther(r.body, {
            kind: "mask",
            name: `${d.from ?? d.joint}_mask`,
            joint: d.joint,
            polygon,
            from: d.from ?? "",
          })
        : addOther(r.body, { kind: "hitbox", name: `${d.joint}_hit`, joint: d.joint, polygon });
    applyRig(r, { ...r, body: out.body }, false);
    setOther(out.name);
  };
  const changeOther = (name: string, change: OtherChange, local = false) => {
    const b = bodyNow.current;
    if (b) bodyEdits.commit(updateOther(b, name, change), { local });
  };
  const renameOtherTo = (from: string, typed: string) => {
    const r = rig.rigging();
    if (!r) return;
    const out = renameOther(r, from, typed);
    if (out.to === from) return;
    applyRig(r, out.rig, false);
    setOther(out.to);
  };
  const deleteOther = (name: string) => {
    const r = rig.rigging();
    if (!r) return;
    applyRig(r, removeOther(r, name), false);
    if (other === name) setOther(null);
  };

  /** Changes a joint's own fields; bendy pieces get fresh meshes once a drag ends. */
  const editJoint = (name: string, change: Partial<BodyFile["joints"][number]>, local = false) => {
    const b = bodyNow.current;
    if (!b) return;
    const next = { ...b, joints: b.joints.map((j) => (j.name === name ? { ...j, ...change } : j)) };
    if (local) bodyEdits.commit(next, { local: true });
    else bodyEdits.commitRemeshed(next);
  };

  /** The piece's new picture, saved: point the piece at it, moved so nothing shifts. */
  const pictureSaved = (p: ScenePiece, rel: string, shift: Pt) => {
    const r2 = (v: number) => Math.round(v * 100) / 100;
    edit((s) =>
      updatePiece(s, p.name, {
        image: rel,
        previous: p.image,
        x: r2((p.x ?? 0) + shift[0]),
        y: r2((p.y ?? 0) + shift[1]),
      }),
    );
    setHistory([0, 0]);
  };

  // ── keys ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const k = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      if (rigTool) {
        // A joint tool: Esc lets go (the parent pick, the joint, then the layers), V goes back to
        // moving layers; with the Joints tool, P picks a new parent, Delete deletes (Mod+D and
        // F2 are the joint keys shared with Animate).
        const edits = rigTool === "joints" && pickedJoint;
        if (mod || e.altKey) return;
        else if (k === "escape") {
          if (parenting) setParenting(false);
          else if (other) setOther(null);
          else if (joint) pickJoint(null);
          else setSelected([]);
        } else if (k === "v") setRigTool(null);
        else if (k === "j") setRigTool("joints");
        else if (k === "p" && edits) setParenting(true);
        else if ((k === "delete" || k === "backspace") && rigTool === "joints" && otherItem)
          deleteOther(otherItem.name);
        else if ((k === "delete" || k === "backspace") && edits) rig.remove([pickedJoint]);
        else return;
        e.preventDefault();
        return;
      }
      if (bending) {
        // The Bend tool: Esc lets the points go (then ends it), V or M ends it, Delete removes
        // the picked points, [ and ] size the weight brush, Mod+A picks every point.
        if (mod && !e.altKey && k === "a" && bendMesh)
          setBendPoints(Array.from({ length: pointCount(bendMesh) }, (_, i) => i));
        else if (mod || e.altKey) return;
        else if (k === "escape") {
          if (bendPoints.length) setBendPoints([]);
          else setBending(false);
        } else if (k === "v" || k === "m") setBending(false);
        else if ((k === "delete" || k === "backspace") && bendView === "points") removeBendPoints();
        else if ((k === "[" || k === "]") && bendView === "weights") {
          const by = Math.max(2, Math.round(weightBrush.size * 0.15));
          changeBrush({
            size: Math.max(4, Math.min(600, weightBrush.size + (k === "]" ? by : -by))),
          });
        } else if (k === "j" && body) void startRigTool("joints");
        else return;
        e.preventDefault();
        return;
      }
      if (mode) {
        // While a picture is open: Enter, Esc and V keep it and go back to moving layers.
        if (mod || e.altKey) return;
        if (k === "escape" && eyedrop) setPicking(false);
        else if (k === "enter" || k === "escape" || k === "v") void finishEdit();
        else if (k === "i" && mode === "draw") setPicking((on) => !on);
        else if (isBrush(mode) && (k === "[" || k === "]")) {
          // Like Photoshop: [ and ] make the brush smaller and bigger.
          const now = brushes[mode].size;
          const by = Math.max(1, Math.round(now * 0.15));
          setBrush(mode, { size: Math.max(1, Math.min(MAX_BRUSH, now + (k === "]" ? by : -by))) });
        } else if (k === "t") startMode("cut");
        else if (k === "c") startMode("crop");
        else if (k === "b") startMode("draw");
        else if (k === "e") startMode("erase");
        else if (k === "r") startMode("restore");
        else return;
        e.preventDefault();
        return;
      }
      if (mod && k === "a") {
        setSelected(scene.pieces.map((p) => p.name));
      } else if (mod && (k === "d" || k === "j") && selected.length) {
        duplicateSelected();
      } else if (mod && !e.altKey && k === "c" && selected.length) {
        copySelected();
      } else if (mod && !e.altKey && k === "v") {
        void pasteClip();
      } else if (e.altKey && !mod && (e.code === "BracketLeft" || e.code === "BracketRight")) {
        // Like Photoshop: Alt+] picks the layer in front, Alt+[ the one behind.
        const n = scene.pieces.length;
        if (!n) return;
        const at = first ? scene.pieces.indexOf(first) : e.code === "BracketRight" ? -1 : n;
        const to = Math.max(0, Math.min(n - 1, at + (e.code === "BracketRight" ? 1 : -1)));
        const p = scene.pieces[to];
        if (p) setSelected([p.name]);
      } else if (mod || e.altKey) {
        return;
      } else if (k === "f2" && first && selected.length === 1) {
        setRenameAsk((a) => ({ name: first.name, n: (a?.n ?? 0) + 1 }));
      } else if (k === "escape") setSelected([]);
      else if (k === "backspace" || k === "delete") void removeSelected();
      else if (k.startsWith("arrow") && selected.length) {
        const d = e.shiftKey ? 10 : 1;
        nudge(
          k === "arrowleft" ? -d : k === "arrowright" ? d : 0,
          k === "arrowup" ? -d : k === "arrowdown" ? d : 0,
        );
      } else if ((k === "]" || k === "[") && first)
        edit((s) => step(s, first.name, k === "]" ? 1 : -1));
      else if (k === "h" && first)
        edit((s) =>
          updatePiece(s, first.name, {
            hidden: first.hidden ? undefined : true,
          }),
        );
      else if (k === "l" && first)
        edit((s) =>
          updatePiece(s, first.name, {
            locked: first.locked ? undefined : true,
          }),
        );
      else if (k === "j" && body) void startRigTool("joints");
      else if (k === "m" && first && isPlaced(first) && selected.length === 1) void startBend();
      else if (k === "t" && first && !first.locked) startMode("cut");
      else if (k === "c" && first && !first.locked) startMode("crop");
      else if (k === "b" && first && !first.locked) startMode("draw");
      else if (k === "e" && first && !first.locked) startMode("erase");
      else if (k === "r" && first && !first.locked) startMode("restore");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  });

  // ── pointer ──────────────────────────────────────────────────────────────
  const world = (e: { clientX: number; clientY: number }): Pt =>
    canvas.current?.toWorld(e.clientX, e.clientY) ?? [0, 0];

  const drag = (move: (ev: PointerEvent) => void, done?: (ev: PointerEvent) => void) => {
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      done?.(ev);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const onBoardDown = (e: React.PointerEvent) => {
    const t = e.target as HTMLElement;
    if (e.button !== 0 || t.closest("button, input, textarea, [data-float]")) return;
    if (mode || rigTool || bending || !jointView.picks("pictures")) return;
    const at = world(e);
    const hit = pick(at[0], at[1]);
    if (!hit) return;
    e.stopPropagation();
    e.preventDefault();
    const add = e.shiftKey;
    const names =
      add || selected.includes(hit.name) ? [...new Set([...selected, hit.name])] : [hit.name];
    if (add) selectPiece(hit.name, true);
    else if (!selected.includes(hit.name)) setSelected([hit.name]);
    const start = shown.current;
    const origin = new Map(
      names
        .map((n) => start.pieces.find((p) => p.name === n))
        .filter((p): p is ScenePiece => Boolean(p && isPlaced(p) && !p.locked))
        .map((p) => [p.name, [p.x ?? 0, p.y ?? 0] as Pt]),
    );
    let moved = false;
    drag(
      (ev) => {
        const now = world(ev);
        const dx = now[0] - at[0];
        const dy = now[1] - at[1];
        if (!moved && Math.hypot(dx, dy) < 1) return;
        moved = true;
        live((s) =>
          [...origin].reduce(
            (acc, [n, [x, y]]) =>
              updatePiece(acc, n, {
                x: px(x + dx),
                y: px(y + dy),
              }),
            s,
          ),
        );
      },
      () => moved && settle(),
    );
  };

  /**
   * A press on empty canvas with the Move tool: a drag draws a box that picks every layer it
   * touches (Shift or Mod adds to what is picked); a click lets the layers go.
   */
  const onEmptyPress = (e: React.PointerEvent) => {
    if (mode || rigTool || bending) return false;
    e.preventDefault();
    const from = world(e);
    const add = e.shiftKey || e.metaKey || e.ctrlKey;
    const base = add ? selected : [];
    const start: Pt = [e.clientX, e.clientY];
    let moved = false;
    setReferencePicked(false);
    drag(
      (ev) => {
        if (!moved && Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) < 4) return;
        moved = true;
        const to = world(ev);
        setMarquee({ from, to });
        const box = {
          x: Math.min(from[0], to[0]),
          y: Math.min(from[1], to[1]),
          w: Math.abs(to[0] - from[0]),
          h: Math.abs(to[1] - from[1]),
        };
        const s = shown.current;
        const hit = piecesIn(s, natural, box, Number.POSITIVE_INFINITY).filter((n) => {
          const p = s.pieces.find((x) => x.name === n);
          return p && !p.locked && drawnIn(p, box);
        });
        setSelected([...new Set([...base, ...hit])]);
      },
      () => {
        setMarquee(null);
        if (!moved && !add) setSelected([]);
      },
    );
    return true;
  };

  /** Sizes from the corner being pulled (`hx`, `hy`: -1 left/top, 1 right/bottom): the opposite corner stays put. */
  const onScaleDown = (e: React.PointerEvent, p: ScenePiece, n: Pt, hx: number, hy: number) => {
    e.stopPropagation();
    e.preventDefault();
    const c: Pt = [p.x ?? 0, p.y ?? 0];
    const s0 = p.scale ?? 1;
    const r = pieceRect(p, n);
    // From the still corner to the centre (the frame's corners: leaned and turned, not mirrored).
    const arm = boxOffset({ ...r, flip: false }, (hx * r.w) / 2, (hy * r.h) / 2);
    const still: Pt = [c[0] - arm[0], c[1] - arm[1]];
    const from = world(e);
    const d0 = Math.max(1, Math.hypot(from[0] - still[0], from[1] - still[1]));
    drag(
      (ev) => {
        const now = world(ev);
        const s = Math.max(
          0.01,
          Math.round(s0 * (Math.hypot(now[0] - still[0], now[1] - still[1]) / d0) * 1000) / 1000,
        );
        live((x) =>
          updatePiece(x, p.name, {
            scale: s,
            ...(p.scaleY !== undefined
              ? { scaleY: Math.round(p.scaleY * (s / s0) * 1000) / 1000 }
              : {}),
            x: px(still[0] + (arm[0] * s) / s0),
            y: px(still[1] + (arm[1] * s) / s0),
          }),
        );
      },
      () => settle(),
    );
  };

  const onRotateDown = (e: React.PointerEvent, p: ScenePiece) => {
    e.stopPropagation();
    e.preventDefault();
    const c: Pt = [p.x ?? 0, p.y ?? 0];
    const from = world(e);
    const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]);
    const r0 = p.rotate ?? 0;
    drag(
      (ev) => {
        const now = world(ev);
        let r = normalTurn(r0 + ((Math.atan2(now[1] - c[1], now[0] - c[0]) - a0) * 180) / Math.PI);
        if (ev.shiftKey) r = Math.round(r / 15) * 15;
        live((x) => updatePiece(x, p.name, { rotate: r }));
      },
      () => settle(),
    );
  };

  // ── render ───────────────────────────────────────────────────────────────
  const surface = BACKDROPS.find((b) => b.value === backdrop)?.className;
  const refRel = master?.image ?? server.reference ?? "master.png";
  const refUrl = url(refRel);
  const index = first ? scene.pieces.indexOf(first) : -1;
  const count = scene.pieces.length;

  const boxStyle = (p: ScenePiece, n: Pt, at = shownPlacement(p)): React.CSSProperties => {
    const r = pieceRect(p, n);
    return {
      left: at.x - r.w / 2,
      top: at.y - r.h / 2,
      width: r.w,
      height: r.h,
      transform: pieceTransform(p, at.rotate),
    };
  };

  const outfitSwitch = (
    <OutfitSwitch
      outfits={outfits}
      worn={worn}
      onWear={(o) => {
        setWorn(o);
        choose([]);
      }}
      onAdd={addOutfit}
      onRemove={removeOutfit}
    />
  );
  /** What the picked layers' panel can do to them. */
  const layerActions: LayerActions = {
    locked: first?.locked === true,
    mirrored: first?.flip === true,
    onTurn: turn,
    onMirror: () => eachSelected((p) => ({ flip: p.flip ? undefined : true })),
    onFlip: () => eachSelected(flippedUpsideDown),
    onStep: (by) => first && edit((s) => step(s, first.name, by)),
    canForward: selected.length === 1 && index < count - 1,
    canBackward: selected.length === 1 && index > 0,
    onRedraw: () => void runJob(sceneJob(id, doc, selected, outfit)),
    onRemove: () => void removeSelected(),
  };
  const palette = (
    <ToolPalette
      tool={mode}
      rigTool={rigTool}
      canEdit={Boolean(
        first && isPlaced(first) && firstSize && !first.locked && selected.length === 1,
      )}
      hasBody={Boolean(body)}
      picked={Boolean(first && isPlaced(first) && !rigTool)}
      onTool={startMode}
      onRigTool={(t) => void startRigTool(t)}
      onMove={() => {
        setRigTool(null);
        setBending(false);
        void finishEdit();
      }}
      bending={bending}
      canBend={Boolean(first && isPlaced(first) && selected.length === 1)}
      onBend={() => (bending ? setBending(false) : void startBend())}
    />
  );

  return (
    <div className="flex min-h-0 flex-1">
      <LayersPanel
        character={id}
        scene={scene}
        selected={selected}
        url={url}
        masterUrl={refUrl}
        masterPath={`${dir}/${refRel}`}
        masterName={onCanvas ?? "Master"}
        reference={reference}
        onReference={setReference}
        referencePicked={referencePicked}
        fade={fade}
        onPickReference={() => {
          setRigTool(null);
          const pick = () => {
            setSelected([]);
            setReferencePicked(true);
          };
          if (mode) void finishEdit().then(pick);
          else pick();
        }}
        onSelect={choose}
        onChange={(names, change, still) => {
          const fn = (s: Scene) => names.reduce((acc, n) => updatePiece(acc, n, change), s);
          if (still) live(fn);
          else edit(fn);
        }}
        onSettle={settle}
        onMove={(name, to) => edit((s) => reorder(s, name, to))}
        onAdd={(name) => void addPart(name)}
        onRemove={removeSelected}
        onDuplicate={duplicateSelected}
        onCopy={copySelected}
        onPaste={() => void pasteClip()}
        onRename={renameLayer}
        renameAsk={renameAsk}
        cuts={cuts}
        onNewMask={(name) => {
          const p = byName.get(name);
          const j = p ? jointOf(p) : undefined;
          if (j && body?.pieces.some((x) => x.name === name)) void newOther("mask", j, name);
          else toast("Save the layer onto a joint first: a mask starts at a layer of the rig.");
        }}
        onMode={onMode}
        tree={
          body?.joints.length ? (
            <JointTree
              character={id}
              joints={body.joints}
              pieces={scene.pieces.filter((p) => isPlaced(p) || !p.image)}
              jointOf={jointOf}
              selected={selected}
              url={url}
              onSelect={choose}
              onAttach={attach}
              picked={pickedJoint ? [pickedJoint] : []}
              onPick={pickFromTree}
              edit={treeEdits}
              renaming={renamingJoint}
              onRenaming={setRenamingJoint}
              others={{
                items: others,
                picked: otherItem?.name ?? null,
                onPick: (n) => void pickOther(n),
                onNew: (kind, j, piece) => void newOther(kind, j, piece),
                onDelete: deleteOther,
                ...(cuts ? { cuts } : {}),
              }}
            />
          ) : null
        }
        tray={
          <PicturesTray
            pictures={scene.pieces.filter((p) => p.image && !isPlaced(p))}
            selected={selected}
            url={url}
            onSelect={choose}
            onFiles={(files) => void addPictures(files)}
          />
        }
      />

      {/* biome-ignore lint/a11y/noStaticElementInteractions: pictures dropped onto the canvas */}
      <div
        className="flex min-h-0 min-w-0 flex-1 flex-col"
        onDragOver={(e) => {
          const t = e.dataTransfer.types;
          if (rigTool || (!t.includes("text/x-piece") && !t.includes("Files"))) return;
          e.preventDefault();
        }}
        onDrop={(e) => {
          if (rigTool) return;
          const name = e.dataTransfer.getData("text/x-piece");
          const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
          if (!name && !files.length) return;
          e.preventDefault();
          if (name) placeAt(name, world(e));
          else void addPictures(files, world(e));
        }}
      >
        {rigTool === "turn" || rigTool === "shift" ? (
          <Standing
            id={id}
            tool={rigTool}
            size={size}
            picked={pickedJoint}
            onPick={pickJoint}
            palette={palette}
            outfitSwitch={outfitSwitch}
            layersUnsaved={h.dirty}
          />
        ) : (
          <>
            <CharacterBar>
              {bending ? (
                <BendBar
                  view={bendView}
                  onView={setBendView}
                  brush={weightBrush}
                  onBrush={changeBrush}
                  picked={bendPoints.length}
                  onRemove={removeBendPoints}
                  outline={outline}
                  onOutline={(o) => void traceOutline(o)}
                  onOutlineEnd={endOutline}
                  onFill={fillMesh}
                />
              ) : mode ? (
                <SceneTools
                  tool={mode}
                  brush={brushes[isBrush(mode) ? mode : "draw"]}
                  color={color}
                  swatches={swatches}
                  picking={eyedrop}
                  sample={eyedrop ? sample : null}
                  onBrush={(change) => {
                    if (isBrush(mode)) setBrush(mode, change);
                  }}
                  onColor={setColor}
                  onPicking={setPicking}
                  onApply={() => void finishEdit()}
                />
              ) : (
                <>
                  <PosePicker
                    main={server.reference ?? "master.png"}
                    masters={doc.masters ?? []}
                    url={url}
                    canvas={onCanvas}
                    onCanvas={(name) => {
                      setCanvasName(name);
                      // Joints and meshes are on the main canvas only.
                      if (name) {
                        setRigTool(null);
                        setBending(false);
                      }
                    }}
                    onAdd={(typed) => {
                      const name = partName(
                        typed,
                        (doc.masters ?? []).map((m) => m.name),
                      );
                      const image = server.reference ?? "master.png";
                      h.record((s) => ({
                        ...s,
                        masters: [...(s.masters ?? []), { name, image, pieces: mainPlacements(s) }],
                      }));
                      setCanvasName(name);
                      setRigTool(null);
                    }}
                    onRemove={(name) => {
                      if (onCanvas === name) setCanvasName(null);
                      edit((s) => ({
                        ...s,
                        masters: (s.masters ?? []).filter((m) => m.name !== name),
                      }));
                    }}
                  />
                  <span className="mx-1 h-4 w-px shrink-0 bg-line" />
                  {outfitSwitch}
                </>
              )}
            </CharacterBar>
            <CanvasViewport
              label="Scene canvas"
              fitKey={id}
              handle={canvas}
              onBackground={() => {
                if (bending) setBendPoints([]);
                else if (rigTool) {
                  pickJoint(null);
                  setOther(null);
                  setParenting(false);
                } else if (!mode) setSelected([]);
              }}
              onPress={onEmptyPress}
              info={<ViewSwitches character={id} />}
              bar={
                body && !mode && !bending ? (
                  <PickPath
                    joints={body.joints}
                    joint={rigTool ? pickedJoint : pathLayer ? jointOf(pathLayer) : null}
                    piece={rigTool ? null : pathLayer?.name}
                    onPick={(name) => pickFromTree([name])}
                  />
                ) : null
              }
              overlay={
                <>
                  <Commentable surface={commentOn} />
                  {bending && bendHint ? (
                    <p className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-surface/85 px-3 py-1 text-xs text-muted shadow-raised">
                      {bendHint}
                    </p>
                  ) : null}
                  {drawing ? (
                    <p className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-surface/85 px-3 py-1 text-xs text-muted shadow-raised">
                      Click out the {drawing.kind === "mask" ? "mask" : "hit box"}: click the first
                      corner or press Enter to close it · Esc cancels
                    </p>
                  ) : null}
                  {parenting && pickedJoint ? (
                    <p className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-surface/85 px-3 py-1 text-xs text-muted shadow-raised">
                      Click the joint {jointWords(pickedJoint)} should hang from · Esc cancels
                    </p>
                  ) : null}
                </>
              }
              palette={palette}
            >
              {(view) => (
                <div
                  ref={board}
                  className={cn(
                    "relative rounded-[var(--radius-sheet)] shadow-raised ring-1 ring-line",
                    surface,
                  )}
                  style={{ width: size[0], height: size[1] }}
                  onPointerDown={onBoardDown}
                >
                  {reference !== "off" ? (
                    <img
                      src={refUrl}
                      alt=""
                      draggable={false}
                      className="pointer-events-none absolute inset-0 size-full"
                      style={{
                        opacity: fade / 100,
                        filter: reference === "grey" ? "grayscale(1)" : undefined,
                      }}
                    />
                  ) : null}

                  {scene.pieces.map((p) => {
                    if (!isPlaced(p)) return null;
                    const n = natural[p.image];
                    // The open picture is drawn by its editor, in the same place.
                    const open = mode !== null && p.name === first?.name;
                    return (
                      <img
                        key={p.name}
                        src={url(p.image)}
                        alt={p.name}
                        draggable={false}
                        className={cn(
                          "pointer-events-none absolute max-w-none",
                          (!visible(p) || open) && "hidden",
                        )}
                        style={
                          n
                            ? {
                                ...boxStyle(p, n),
                                mixBlendMode: BLENDS.find((b) => b.value === (p.blend ?? "normal"))
                                  ?.css as React.CSSProperties["mixBlendMode"],
                              }
                            : { visibility: "hidden" }
                        }
                        onLoad={(e) => {
                          const img = e.currentTarget;
                          noteSize(p.image, img.src, [img.naturalWidth, img.naturalHeight]);
                        }}
                      />
                    );
                  })}

                  {!rigTool && !mode && body?.joints.length ? (
                    <div className="pointer-events-none absolute inset-0 opacity-60">
                      <JointsOverlay
                        body={body}
                        zoom={view.z}
                        picked={null}
                        world={world}
                        hidden={jointView.hidden}
                        view={boneView}
                        onTag={(name) => pickFromTree([name])}
                      />
                    </div>
                  ) : null}

                  {mode ? null : (
                    <Lit>
                      {(name) => {
                        const p = byName.get(name);
                        const n = p?.image ? natural[p.image] : undefined;
                        if (!p || !isPlaced(p) || !n || selected.includes(name)) return null;
                        return (
                          <Selection
                            piece={p}
                            src={url(p.image)}
                            natural={n}
                            at={shownPlacement(p)}
                            zoom={view.z}
                            handles={false}
                            onScale={() => {}}
                            onRotate={() => {}}
                          />
                        );
                      }}
                    </Lit>
                  )}

                  {selected.map((name) => {
                    const p = byName.get(name);
                    const n = p?.image ? natural[p.image] : undefined;
                    if (!p || !isPlaced(p) || !n || mode) return null;
                    return (
                      <Selection
                        key={name}
                        piece={p}
                        src={url(p.image)}
                        natural={n}
                        at={shownPlacement(p)}
                        zoom={view.z}
                        handles={selected.length === 1 && !p.locked && !rigTool && !bending}
                        onScale={(e, hx, hy) => onScaleDown(e, p, n, hx, hy)}
                        onRotate={(e) => onRotateDown(e, p)}
                      />
                    );
                  })}

                  {bending && bendMesh ? (
                    <BendOverlay
                      mesh={bendMesh}
                      zoom={view.z}
                      world={world}
                      view={bendView}
                      picked={bendPoints}
                      onPick={setBendPoints}
                      onMesh={setMesh}
                      joint={weightJoint}
                      brush={weightBrush}
                    />
                  ) : null}

                  {rigTool === "joints" && body ? (
                    <JointsOverlay
                      body={body}
                      zoom={view.z}
                      picked={pickedJoint}
                      world={world}
                      hidden={jointView.hidden}
                      locked={jointView.locked}
                      view={boneView}
                      edit={{
                        onPick: (name) => {
                          pickJoint(name);
                          setParenting(false);
                        },
                        onMove: (name, at, local) => editJoint(name, { at }, local),
                        onTip: (name, tip, local, children) => {
                          const b = bodyNow.current;
                          if (!children || !b) editJoint(name, { tip }, local);
                          else if (local) bodyEdits.commit(moveTip(b, name, tip, true), { local });
                          else bodyEdits.commitRemeshed(moveTip(b, name, tip, true));
                        },
                        onCreate: createJoint,
                        onRedraw: (name, at, tip, local) => editJoint(name, { at, tip }, local),
                        parenting,
                        onParent: (name) => {
                          setParenting(false);
                          if (name && pickedJoint && name !== pickedJoint)
                            rig.parent(pickedJoint, name);
                        },
                      }}
                    />
                  ) : null}

                  {body && !mode && !bending && (jointView.shows("others") || drawing) ? (
                    <OthersOverlay
                      body={body}
                      zoom={view.z}
                      world={world}
                      picked={otherItem?.name ?? null}
                      pickable={jointView.picks("others")}
                      editable={rigTool === "joints"}
                      onPick={(n) => void pickOther(n)}
                      onChange={changeOther}
                      drawing={drawing}
                      onDrawn={finishDrawing}
                    />
                  ) : null}

                  {marquee ? (
                    <div
                      className="pointer-events-none absolute border-accent bg-accent/10"
                      style={{
                        left: Math.min(marquee.from[0], marquee.to[0]),
                        top: Math.min(marquee.from[1], marquee.to[1]),
                        width: Math.abs(marquee.to[0] - marquee.from[0]),
                        height: Math.abs(marquee.to[1] - marquee.from[1]),
                        borderWidth: 1 / view.z,
                        borderStyle: "solid",
                      }}
                    />
                  ) : null}

                  {mode && first && isPlaced(first) && firstSize && project ? (
                    <ScenePaint
                      key={`${first.name}:${first.image}`}
                      project={project}
                      character={id}
                      piece={first}
                      natural={firstSize}
                      src={src(first.image)}
                      reference={refUrl}
                      canvasSize={size}
                      tool={mode}
                      brush={brushes[isBrush(mode) ? mode : "draw"]}
                      color={color}
                      picking={eyedrop}
                      sample={sample}
                      zoom={view.z}
                      world={world}
                      control={control}
                      onHistory={(u, r) => setHistory([u, r])}
                      onSaved={(rel, shift) => pictureSaved(first, rel, shift)}
                      onEyedrop={eyedropAt}
                    />
                  ) : null}
                </div>
              )}
            </CanvasViewport>
          </>
        )}
      </div>

      <Resizable
        as="aside"
        id="build.right"
        edge="left"
        size={300}
        min={220}
        max={560}
        className="flex flex-col border-l border-line"
      >
        {rigTool === "joints" && body && otherItem ? (
          <OtherInspector
            item={otherItem}
            body={body}
            onRename={(typed) => renameOtherTo(otherItem.name, typed)}
            onChange={(change, local) => changeOther(otherItem.name, change, local)}
            onDelete={() => deleteOther(otherItem.name)}
          />
        ) : rigTool && body ? (
          <JointInspector
            id={id}
            name={pickedJoint}
            body={body}
            layers={rigTool === "joints" ? selected : []}
            onBody={(next) => bodyEdits.commit(next)}
            onJoint={(change, live) => pickedJoint && editJoint(pickedJoint, change, live)}
            onColor={(color) => pickedJoint && rig.recolor([pickedJoint], color)}
            onInherit={(inherit) => pickedJoint && rig.setJoints([pickedJoint], { inherit })}
            onParent={(parent) => pickedJoint && rig.parent(pickedJoint, parent)}
            tool={rigTool}
            onTool={(t) => void startRigTool(t)}
          />
        ) : referencePicked ? (
          <SceneInspector
            reference={reference}
            referenceName={onCanvas ?? "main"}
            referenceUrl={refUrl}
            referencePath={`${dir}/${refRel}`}
            fade={fade}
            onReference={setReference}
            onFade={setFade}
            onCutNew={() => void addPart("part")}
          />
        ) : first && selected.length === 1 ? (
          <PieceInspector
            character={id}
            piece={first}
            joint={jointOf(first)}
            joints={body?.joints.map((j) => j.name) ?? []}
            onJoint={(joint) => edit((s) => updatePiece(s, first.name, { joint }))}
            onChange={(change) => edit((s) => updatePiece(s, first.name, change))}
            onLive={(change) => live((s) => updatePiece(s, first.name, change))}
            onBlend={setBlend}
            actions={layerActions}
            bend={
              bodyPiece && body
                ? {
                    joints: bendList,
                    own: bodyPiece.joint,
                    all: body.joints.map((j) => j.name),
                    points: bendMesh ? pointCount(bendMesh) : null,
                    editing: bending,
                    onJoints: setBendList,
                    onEdit: () => void startBend(),
                    onAuto: autoMesh,
                    shared: bodyPiece.meshOf ?? null,
                    sources: meshSources(body, bodyPiece.name),
                    onShare: shareMesh,
                    paint:
                      bending && bendView === "weights" && bendMesh
                        ? { joints: weightList, joint: weightJoint, onJoint: setWeightJoint }
                        : null,
                  }
                : undefined
            }
          />
        ) : selected.length > 1 ? (
          <LayersInspector
            pieces={selected.flatMap((n) => byName.get(n) ?? [])}
            onBlend={setBlend}
            actions={layerActions}
          />
        ) : (
          <CanvasInspector
            size={size}
            onSize={(canvas) => edit((s) => ({ ...s, canvas }))}
            backdrop={backdrop}
            onBackdrop={setBackdrop}
            snap={snap}
            onSnap={setSnap}
            counts={
              body
                ? {
                    joints: body.joints.length,
                    layers: body.pieces.length,
                    points: body.pieces.reduce((n, p) => n + (p.mesh?.vertices.length ?? 0) / 2, 0),
                  }
                : null
            }
          />
        )}
      </Resizable>
    </div>
  );
}

// ── layers ────────────────────────────────────────────────────────────────

const ROW = 44;
const MASTER_LABEL: Record<Reference, string> = {
  grey: "grey",
  colour: "colour",
  off: "hidden",
};

/**
 * The pieces as layers, front first, over the master as the background layer. Like Photoshop:
 * click the eye to show or hide (drag down the eyes for many, Alt-click to show only one),
 * Shift-click a range, Mod-click to add, drag to reorder.
 */
function LayersPanel({
  character,
  scene,
  selected,
  url,
  masterUrl,
  masterPath,
  masterName,
  reference,
  onReference,
  onSelect,
  onChange,
  onSettle,
  onMove,
  onAdd,
  onRemove,
  onDuplicate,
  onCopy,
  onPaste,
  onRename,
  renameAsk,
  referencePicked,
  fade,
  onPickReference,
  onMode,
  tree,
  tray,
  onNewMask,
  cuts,
}: {
  /** The character id: a layer dragged into Ask Daichi is its part. */
  character: string;
  scene: Scene;
  selected: string[];
  url: (rel: string) => string;
  /** The shown canvas's master. */
  masterUrl: string;
  /** Its project path. */
  masterPath: string;
  masterName: string;
  reference: Reference;
  onReference: (r: Reference) => void;
  onSelect: (names: string[]) => void;
  /** Changes the named pieces; `live` keeps it out of history until `onSettle`. */
  onChange: (names: string[], change: Change<ScenePiece>, live?: boolean) => void;
  /** Records the live changes since the first one as one step. */
  onSettle: () => void;
  onMove: (name: string, to: number) => void;
  /** A new body part, named as typed. */
  onAdd: (name: string) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onRename: (from: string, to: string) => void;
  /** A layer to start renaming (F2); `n` counts the asks. */
  renameAsk: { name: string; n: number } | null;
  /** The Reference row is picked (its settings show on the right). */
  referencePicked: boolean;
  /** How strongly the Reference shows, 0–100. */
  fade: number;
  onPickReference: () => void;
  onMode: (mode: CharacterMode) => void;
  /** The joints with their pieces inside (none before the body has joints). */
  tree: React.ReactNode;
  /** The pictures not on the canvas yet, at the bottom. */
  tray: React.ReactNode;
  /** A new mask starting at this layer (once it is in the rig). */
  onNewMask?: ((name: string) => void) | undefined;
  /** For each layer a mask cuts, the mask. */
  cuts?: Map<string, string> | undefined;
}) {
  const count = scene.pieces.length;
  const [filter, setFilter] = useState("");
  const [jointsOpen, setJointsOpen] = useSection("build.joints");
  const [layersOpen, setLayersOpen] = useSection("build.layers", !tree);
  // Renaming a layer (F2) happens in its row: open the layers for it.
  useEffect(() => {
    if (renameAsk) setLayersOpen(true);
  }, [renameAsk, setLayersOpen]);
  // Front first, like a layers panel.
  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase().replaceAll(" ", "_");
    const all = [...scene.pieces].reverse();
    return q ? all.filter((p) => p.name.includes(q)) : all;
  }, [scene.pieces, filter]);
  const at = useMemo(() => new Map(scene.pieces.map((p, i) => [p.name, i])), [scene.pieces]);
  /** Where a dragged layer would land: before (in front of) or after the row. */
  const [over, setOver] = useState<{ name: string; after: boolean } | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  /** The layer being renamed and what's typed so far. */
  const [renaming, setRenaming] = useState<{ name: string; text: string } | null>(null);
  /** The last plain or Mod click, where Shift-click ranges start. */
  const anchor = useRef<string | null>(null);
  /** Dragging down the eyes: what they become. */
  const eyes = useRef<{ hidden: boolean } | null>(null);
  const [lastReference, setLastReference] = useState<Exclude<Reference, "off">>("grey");
  const picked = scene.pieces.filter((p) => selected.includes(p.name));
  const allLocked = picked.length > 0 && picked.every((p) => p.locked);

  const add = () => {
    if (naming === null) return;
    onAdd(naming);
    setNaming(null);
  };

  const startRename = (name: string) => setRenaming({ name, text: name.replaceAll("_", " ") });
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when a rename is asked for
  useEffect(() => {
    if (renameAsk) startRename(renameAsk.name);
  }, [renameAsk?.n]);
  /** Right-click on a layer: it acts on the selection, which the right-click picked. */
  const rowMenu = (p: ScenePiece): (MenuItem | "separator")[] => [
    { label: "Copy", icon: Copy, shortcut: "Mod+C", onSelect: onCopy },
    { label: "Paste", icon: Layers, shortcut: "Mod+V", onSelect: onPaste },
    { label: "Duplicate", icon: Copy, shortcut: "Mod+D", onSelect: onDuplicate },
    {
      label: "Rename",
      icon: Pencil,
      disabled: selected.length > 1,
      onSelect: () => startRename(p.name),
    },
    ...(onNewMask
      ? [{ label: "New mask", icon: SquareDashed, onSelect: () => onNewMask(p.name) }]
      : []),
    "separator",
    { label: "Delete", icon: Trash2, danger: true, shortcut: "Delete", onSelect: onRemove },
  ];
  const finishRename = () => {
    if (renaming?.text.trim()) onRename(renaming.name, renaming.text);
    setRenaming(null);
  };

  const click = (e: React.MouseEvent, name: string) => {
    const from = anchor.current ? rows.findIndex((p) => p.name === anchor.current) : -1;
    if (e.shiftKey && from >= 0) {
      const to = rows.findIndex((p) => p.name === name);
      const [a, b] = from < to ? [from, to] : [to, from];
      onSelect(rows.slice(a, b + 1).map((p) => p.name));
      return;
    }
    anchor.current = name;
    if (e.metaKey || e.ctrlKey) {
      onSelect(selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name]);
    } else onSelect([name]);
  };

  const eyeDown = (e: React.PointerEvent, p: ScenePiece) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (e.altKey) {
      // Show only this one; again shows them all.
      const others = scene.pieces.filter((q) => q.name !== p.name);
      const solo = !p.hidden && others.every((q) => q.hidden);
      if (solo)
        onChange(
          others.map((q) => q.name),
          { hidden: undefined },
        );
      else {
        onChange([p.name], { hidden: undefined }, true);
        onChange(
          others.map((q) => q.name),
          { hidden: true },
          true,
        );
        onSettle();
      }
      return;
    }
    eyes.current = { hidden: !p.hidden };
    onChange([p.name], { hidden: p.hidden ? undefined : true }, true);
    const up = () => {
      window.removeEventListener("pointerup", up);
      if (eyes.current) onSettle();
      eyes.current = null;
    };
    window.addEventListener("pointerup", up);
  };

  const eyeEnter = (p: ScenePiece) => {
    const d = eyes.current;
    if (!d || Boolean(p.hidden) === d.hidden) return;
    onChange([p.name], { hidden: d.hidden ? true : undefined }, true);
  };

  const showMaster = () => {
    if (reference === "off") onReference(lastReference);
    else {
      setLastReference(reference);
      onReference("off");
    }
  };

  return (
    <nav className="flex w-64 shrink-0 flex-col border-r border-line">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line pr-2 pl-2">
        <ModeSwitch value="build" onChange={onMode} />
        <div className="ml-auto flex items-center gap-0.5">
          <IconButton
            size="sm"
            icon={Lock}
            label={allLocked ? "Unlock selected" : "Lock selected"}
            active={allLocked}
            disabled={picked.length === 0}
            onClick={() =>
              onChange(
                picked.map((p) => p.name),
                { locked: allLocked ? undefined : true },
              )
            }
          />
          <IconButton
            size="sm"
            icon={Plus}
            label="Add body part"
            active={naming !== null}
            onClick={() => setNaming((n) => (n === null ? "" : null))}
          />
          <IconButton
            size="sm"
            icon={Trash2}
            label="Delete selected"
            shortcut="Delete"
            disabled={picked.length === 0}
            onClick={onRemove}
          />
          <Menu
            trigger={<IconButton icon={MoreHorizontal} label="Layer options" />}
            items={[
              {
                label: "Copy",
                icon: Copy,
                shortcut: "Mod+C",
                disabled: picked.length === 0,
                onSelect: onCopy,
              },
              { label: "Paste", icon: Layers, shortcut: "Mod+V", onSelect: onPaste },
              {
                label: "Duplicate",
                icon: Copy,
                shortcut: "Mod+D",
                disabled: picked.length === 0,
                onSelect: onDuplicate,
              },
              {
                label: "Rename",
                icon: Pencil,
                disabled: picked.length !== 1,
                onSelect: () => {
                  const p = picked[0];
                  if (p) startRename(p.name);
                },
              },
              "separator",
              {
                label: "Show all layers",
                icon: Eye,
                disabled: !scene.pieces.some((p) => p.hidden),
                onSelect: () =>
                  onChange(
                    scene.pieces.filter((p) => p.hidden).map((p) => p.name),
                    { hidden: undefined },
                  ),
              },
              {
                label: "Unlock all layers",
                icon: Lock,
                disabled: !scene.pieces.some((p) => p.locked),
                onSelect: () =>
                  onChange(
                    scene.pieces.filter((p) => p.locked).map((p) => p.name),
                    { locked: undefined },
                  ),
              },
              "separator",
              {
                label: "Select all layers",
                shortcut: "Mod+A",
                disabled: count === 0,
                onSelect: () => onSelect(scene.pieces.map((p) => p.name)),
              },
              {
                label: "Deselect layers",
                shortcut: "Esc",
                disabled: selected.length === 0,
                onSelect: () => onSelect([]),
              },
            ]}
          />
        </div>
      </div>
      <ListSection
        label="Layers"
        grow={false}
        count={count}
        open={layersOpen}
        onToggle={() => setLayersOpen(!layersOpen)}
        drag={dragRef(spotRef(`.daichi/characters/${character}/scene.json`, "/pieces"), "Layers")}
      >
        {count > 8 ? (
          <SearchInput
            value={filter}
            onChange={setFilter}
            placeholder="Find a layer"
            className="px-2 pb-2"
          />
        ) : null}
        {naming !== null ? (
          <div className="flex items-center gap-1 px-2 pb-2">
            <Input
              autoFocus
              aria-label="Body part name"
              placeholder="Name, e.g. arm_left"
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") add();
                else if (e.key === "Escape") setNaming(null);
                else return;
                e.preventDefault();
                e.stopPropagation();
              }}
              className="min-w-0 flex-1"
            />
            <Button size="sm" variant="primary" onClick={add}>
              Add
            </Button>
          </div>
        ) : null}
        {count === 0 && naming === null ? (
          <div className="grid gap-3 px-4 py-2 text-xs text-muted">
            <p>
              No layers. Add a body part: it starts as the whole master, and you draw around the
              part to keep.
            </p>
            <Button
              size="sm"
              icon={Plus}
              className="justify-self-start"
              onClick={() => setNaming("")}
            >
              Add body part
            </Button>
          </div>
        ) : null}
        {count > 0 && rows.length === 0 ? (
          <p className="px-4 py-2 text-xs text-faint">No layer named like that.</p>
        ) : null}
        <VirtualList
          className="min-h-0 flex-initial px-2"
          items={rows}
          rowHeight={ROW}
          getKey={(p) => p.name}
          scrollTo={selected[0] ? rows.findIndex((p) => p.name === selected[0]) : undefined}
          render={(p) => {
            const on = selected.includes(p.name);
            const drop = over?.name === p.name ? over : null;
            return (
              <div className="relative py-px" style={{ height: ROW }}>
                {drop ? (
                  <span
                    className={cn(
                      "pointer-events-none absolute inset-x-1 z-10 h-0.5 rounded-full bg-accent",
                      drop.after ? "-bottom-px" : "-top-px",
                    )}
                  />
                ) : null}
                <ContextMenu items={rowMenu(p)}>
                  <div
                    onPointerEnter={() => litPiece(p.name)}
                    onPointerLeave={() => litPiece(null)}
                    className={cn(
                      "group flex h-full items-center gap-1 rounded-[var(--radius-card)] pr-1 transition-colors duration-[var(--dur-fast)]",
                      on ? "bg-selected" : "hover:bg-surface-2",
                    )}
                  >
                    <button
                      type="button"
                      aria-label={p.hidden ? `Show ${p.name}` : `Hide ${p.name}`}
                      title={
                        p.hidden
                          ? "Show (H) · Alt-click: show only this"
                          : "Hide (H) · Alt-click: show only this"
                      }
                      onPointerDown={(e) => eyeDown(e, p)}
                      onPointerEnter={() => eyeEnter(p)}
                      className={cn(
                        "grid h-full w-7 shrink-0 place-items-center rounded-[var(--radius-control)] transition-colors duration-[var(--dur-fast)] hover:text-fg",
                        p.hidden ? "text-faint/60" : "text-muted",
                      )}
                    >
                      {p.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </button>
                    <button
                      type="button"
                      draggable
                      title={p.name}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/x-piece", p.name);
                        setRef(e.dataTransfer, `part:${character}/${p.name}`, p.name);
                      }}
                      onDragOver={(e) => {
                        if (!e.dataTransfer.types.includes("text/x-piece")) return;
                        e.preventDefault();
                        const r = e.currentTarget.getBoundingClientRect();
                        const after = e.clientY > r.top + r.height / 2;
                        setOver((o) =>
                          o?.name === p.name && o.after === after ? o : { name: p.name, after },
                        );
                      }}
                      onDragLeave={() => setOver((o) => (o?.name === p.name ? null : o))}
                      onDragEnd={() => setOver(null)}
                      onDrop={(e) => {
                        const name = e.dataTransfer.getData("text/x-piece");
                        const after = over?.after ?? false;
                        setOver(null);
                        const f = at.get(name);
                        const t = at.get(p.name);
                        if (!name || name === p.name || f === undefined || t === undefined) return;
                        // Rows run front first: before a row is in front of it.
                        onMove(name, (after ? t : t + 1) - (f < t ? 1 : 0));
                      }}
                      className={cn(
                        "flex min-w-0 items-center gap-2.5 text-left",
                        renaming?.name !== p.name && "flex-1",
                      )}
                      onClick={(e) => click(e, p.name)}
                      onContextMenu={() => {
                        if (!on) onSelect([p.name]);
                      }}
                      onDoubleClick={() => startRename(p.name)}
                    >
                      <Tooltip
                        side="right"
                        content={p.image ? <PicturePreview src={url(p.image)} /> : "Not drawn yet"}
                      >
                        <span
                          className={cn(
                            "checker grid size-8 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-small)] border",
                            on ? "border-accent/60" : "border-line",
                            p.hidden && "opacity-40",
                          )}
                        >
                          {p.image ? (
                            <img
                              src={url(p.image)}
                              alt=""
                              draggable={false}
                              className="max-h-7 max-w-7 object-contain"
                            />
                          ) : null}
                        </span>
                      </Tooltip>
                      <span className={cn("grid min-w-0", renaming?.name === p.name && "hidden")}>
                        <span
                          className={cn(
                            "truncate text-sm first-letter:uppercase",
                            !isPlaced(p) || p.hidden ? "text-faint" : "text-fg",
                          )}
                        >
                          {p.name.replaceAll("_", " ")}
                        </span>
                        {!isPlaced(p) ? (
                          <span className="text-2xs text-faint">
                            {p.image ? "not placed" : "not drawn"}
                          </span>
                        ) : p.joint ? (
                          <span className="truncate text-2xs text-faint">
                            on {p.joint.replaceAll("_", " ")}
                            {cuts?.get(p.name)
                              ? ` · cut by ${cuts.get(p.name)?.replaceAll("_", " ")}`
                              : ""}
                          </span>
                        ) : null}
                      </span>
                    </button>
                    {renaming?.name === p.name ? (
                      <RenameField
                        value={renaming.text}
                        onChange={(text) => setRenaming({ name: p.name, text })}
                        onDone={finishRename}
                        onCancel={() => setRenaming(null)}
                      />
                    ) : null}
                    <IconButton
                      size="sm"
                      icon={Lock}
                      label={p.locked ? "Unlock (L)" : "Lock (L)"}
                      active={p.locked === true}
                      className={cn(!p.locked && "opacity-0 group-hover:opacity-100")}
                      onClick={() => onChange([p.name], { locked: p.locked ? undefined : true })}
                    />
                  </div>
                </ContextMenu>
              </div>
            );
          }}
        />
      </ListSection>
      {/* The master: the background layer, always at the back. */}
      <div className="shrink-0 px-2 pb-1">
        <div
          className={cn(
            "flex items-center gap-1 rounded-[var(--radius-card)] border-t border-line pt-1 pr-1",
            referencePicked && "bg-selected",
          )}
        >
          <button
            type="button"
            aria-label={reference === "off" ? "Show the master" : "Hide the master"}
            title={reference === "off" ? "Show the master" : "Hide the master"}
            onClick={showMaster}
            className={cn(
              "grid h-9 w-7 shrink-0 place-items-center rounded-[var(--radius-control)] transition-colors duration-[var(--dur-fast)] hover:text-fg",
              reference === "off" ? "text-faint/60" : "text-muted",
            )}
          >
            {reference === "off" ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
          <button
            type="button"
            title="The picture the layers are cut from: always at the back"
            onClick={onPickReference}
            {...dragRef(`file:${masterPath}`, "Reference")}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span
              className={cn(
                "checker grid size-8 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-small)] border border-line",
                reference === "off" && "opacity-40",
              )}
            >
              <img
                src={masterUrl}
                alt=""
                draggable={false}
                className={cn(
                  "max-h-7 max-w-7 object-contain",
                  reference === "grey" && "grayscale",
                )}
              />
            </span>
            <span className="grid min-w-0 flex-1">
              <span
                className={cn("truncate text-sm", reference === "off" ? "text-faint" : "text-fg")}
              >
                Reference
              </span>
              <span className="truncate text-2xs text-faint capitalize">
                {masterName.replaceAll("_", " ")} pose · {MASTER_LABEL[reference]}
              </span>
            </span>
            {reference !== "off" ? (
              <span className="font-mono text-2xs text-faint tabular-nums">{fade}%</span>
            ) : null}
          </button>
          <Lock className="mx-1.5 size-3.5 shrink-0 text-faint" aria-label="Always at the back" />
        </div>
      </div>
      {tree ? (
        <ListSection
          label="Joints"
          grow={false}
          open={jointsOpen}
          onToggle={() => setJointsOpen(!jointsOpen)}
        >
          <div className="min-h-0 overflow-y-auto px-2">{tree}</div>
        </ListSection>
      ) : null}
      <div className="mt-auto shrink-0">{tray}</div>
    </nav>
  );
}

// ── poses ──────────────────────────────────────────────────────────────────

/**
 * Which outfits the scene shows (none: the base look; several can be worn): the same picker as in
 * Animate. Edits go to the last one ticked in list order. "New outfit…" names one, and it starts as
 * the base look; a worn one can be removed here.
 */
function OutfitSwitch({
  outfits,
  worn,
  onWear,
  onAdd,
  onRemove,
}: {
  outfits: string[];
  worn: string[];
  onWear: (worn: string[]) => void;
  onAdd: (name: string) => void;
  /** Takes an outfit (and the layers only it has) out of the scene and the body. */
  onRemove: (name: string) => void;
}) {
  const [naming, setNaming] = useState<string | null>(null);
  const valid = naming !== null && /^[a-z][a-z0-9_]*$/.test(naming) && !outfits.includes(naming);
  const remove = async (name: string) => {
    if (
      await confirmDelete({
        title: `Remove outfit ${name}?`,
        description: "The layers only it has go too.",
        action: "Remove",
      })
    )
      onRemove(name);
  };
  const add = () => {
    if (!valid || naming === null) return;
    onAdd(naming);
    setNaming(null);
  };
  return (
    <div className="relative">
      <OutfitPicker
        outfits={outfits}
        worn={worn}
        onWear={onWear}
        extra={[
          { label: "New outfit…", icon: Plus, onSelect: () => setNaming("") },
          ...worn.map((o) => ({
            label: `Remove ${o.replaceAll("_", " ")}…`,
            icon: Trash2,
            danger: true,
            onSelect: () => void remove(o),
          })),
        ]}
      />
      {naming !== null ? (
        <div
          className={cn(
            float,
            "absolute top-full right-0 z-30 mt-1.5 flex w-64 items-center gap-1",
          )}
        >
          <Input
            autoFocus
            aria-label="New outfit name"
            placeholder="e.g. knight"
            value={naming}
            onChange={(e) => setNaming(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))}
            onKeyDown={(e) => {
              if (e.key === "Enter") add();
              else if (e.key === "Escape") setNaming(null);
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
            className="min-w-0 flex-1 font-mono"
          />
          <Button size="sm" variant="primary" icon={Plus} disabled={!valid} onClick={add}>
            Add
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The poses to arrange the pieces in, as one dropdown: Main (the one the rig uses) and any others.
 * "New pose…" names one and makes it at once, over the main painting; arrange the pieces on it.
 */
function PosePicker({
  main,
  masters,
  url,
  canvas,
  onCanvas,
  onAdd,
  onRemove,
}: {
  /** The main master's picture, character-relative. */
  main: string;
  masters: SceneMaster[];
  url: (rel: string) => string;
  canvas: string | null;
  onCanvas: (name: string | null) => void;
  /** A new pose, named as typed. */
  onAdd: (typed: string) => void;
  onRemove: (name: string) => void;
}) {
  const [naming, setNaming] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // A click anywhere else closes it.
  const open = naming !== null;
  useClickAway(box, open ? () => setNaming(null) : undefined);
  // Opened from a menu, which hands focus back to its button as it closes: take it after.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => input.current?.focus());
    return () => clearTimeout(t);
  }, [open]);
  const add = () => {
    if (!naming?.trim()) return;
    onAdd(naming);
    setNaming(null);
  };
  const shown = masters.find((m) => m.name === canvas);
  return (
    <div className="relative min-w-0">
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            title={shown?.note ?? "The pose the pieces are arranged in"}
            className="flex h-7 min-w-0 items-center gap-1.5 rounded-[var(--radius-control)] pr-1.5 pl-1 hover:bg-surface-2"
          >
            <span className="grid size-5 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-small)] bg-surface-3">
              <img
                src={url(shown?.image ?? main)}
                alt=""
                draggable={false}
                className="max-h-4 max-w-4 object-contain"
              />
            </span>
            <span className="truncate text-sm text-fg capitalize">
              {shown ? shown.name.replaceAll("_", " ") : "Main"}
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-faint" />
          </button>
        }
        items={[
          { label: "New pose…", icon: Plus, onSelect: () => setNaming("") },
          "separator",
          { label: "Main", onSelect: () => onCanvas(null) },
        ]}
        list={masters.map((m) => ({
          id: m.name,
          label: m.name.replaceAll("_", " "),
          onSelect: () => onCanvas(m.name),
          onRemove: () => onRemove(m.name),
          removeLabel: "Remove this pose",
        }))}
      />
      {naming !== null ? (
        <div
          ref={box}
          className={cn(float, "absolute top-full left-0 z-30 mt-1.5 flex w-72 items-center gap-1")}
        >
          <Input
            ref={input}
            autoFocus
            aria-label="New pose name"
            placeholder="Name, e.g. side view"
            value={naming}
            onChange={(e) => setNaming(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") add();
              else if (e.key === "Escape") setNaming(null);
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
            className="min-w-0 flex-1"
          />
          <Button size="sm" variant="primary" onClick={add}>
            Add
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ── toolbars ──────────────────────────────────────────────────────────────

/**
 * The picked layer's controls, floating just above it on the canvas (like Canva), the same size
 * at any zoom.
 */
// ── canvas bits ───────────────────────────────────────────────────────────

/** The piece hovered in a list, drawn by `children` (nothing while none is). */
function Lit({ children }: { children: (piece: string) => React.ReactNode }) {
  const piece = useLitPiece((s) => s.piece);
  return piece ? children(piece) : null;
}

function Selection({
  piece: p,
  src,
  natural,
  at,
  zoom,
  handles,
  onScale,
  onRotate,
}: {
  piece: ScenePiece;
  src: string;
  natural: Pt;
  at: { x: number; y: number; rotate: number };
  zoom: number;
  handles: boolean;
  onScale: (e: React.PointerEvent, hx: number, hy: number) => void;
  onRotate: (e: React.PointerEvent) => void;
}) {
  const r = pieceRect(p, natural);
  const s = Math.min(r.w / natural[0], r.h / natural[1]);
  const inv = `scale(${1 / zoom})`;
  const corner = "absolute size-2.5 rounded-full border border-accent bg-surface shadow-raised";
  // The outline traces what is drawn: the picture's alpha grown by 3 screen pixels, less itself.
  const ring = 3 / (zoom * s);
  const pad = Math.ceil(ring + 2);
  const filter = `sel-${p.name}`;
  return (
    <div
      className="pointer-events-none absolute outline-accent/35 outline-solid"
      style={{
        left: at.x,
        top: at.y,
        width: r.w,
        height: r.h,
        outlineWidth: 1 / zoom,
        transform: `translate(-50%, -50%) rotate(${at.rotate}deg)${p.shear ? ` skewX(${p.shear}deg)` : ""}`,
      }}
    >
      <svg
        aria-hidden
        viewBox={`0 0 ${natural[0]} ${natural[1]}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible text-[var(--accent)]"
        style={p.flip ? { transform: "scaleX(-1)" } : undefined}
      >
        <filter
          id={filter}
          filterUnits="userSpaceOnUse"
          x={-pad}
          y={-pad}
          width={natural[0] + pad * 2}
          height={natural[1] + pad * 2}
        >
          <feMorphology in="SourceAlpha" operator="dilate" radius={ring} result="grown" />
          <feComposite in="grown" in2="SourceAlpha" operator="out" result="edge" />
          <feFlood floodColor="currentColor" />
          <feComposite in2="edge" operator="in" />
        </filter>
        <image href={src} width={natural[0]} height={natural[1]} filter={`url(#${filter})`} />
      </svg>
      {handles ? (
        <>
          {(
            [
              ["0%", "0%", -1, -1, "cursor-nwse-resize"],
              ["100%", "0%", 1, -1, "cursor-nesw-resize"],
              ["0%", "100%", -1, 1, "cursor-nesw-resize"],
              ["100%", "100%", 1, 1, "cursor-nwse-resize"],
            ] as const
          ).map(([l, t, hx, hy, cur]) => (
            <span
              key={`${l}${t}`}
              onPointerDown={(e) => onScale(e, hx, hy)}
              className={cn(corner, "pointer-events-auto", cur)}
              style={{
                left: l,
                top: t,
                transform: `${inv} translate(-50%, -50%)`,
                transformOrigin: "0 0",
              }}
            />
          ))}
          <span
            onPointerDown={onRotate}
            title="Turn (shift snaps to 15°)"
            className="pointer-events-auto absolute grid size-5 cursor-grab place-items-center rounded-full border border-line-2 bg-surface text-muted shadow-raised [&_svg]:size-3"
            style={{
              left: "50%",
              top: 0,
              transform: `${inv} translate(-50%, -190%)`,
              transformOrigin: "0 0",
            }}
          >
            <RotateCw aria-hidden strokeWidth={2} />
          </span>
        </>
      ) : null}
    </div>
  );
}
