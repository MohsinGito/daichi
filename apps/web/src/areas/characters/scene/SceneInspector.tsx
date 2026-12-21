import type { BodyFile } from "@daichi/runtime/rig";
import { useEffect, useState } from "react";
import { dragRef } from "@/data/attach";
import {
  AxisField,
  Button,
  IconButton,
  Input,
  InspectorSection,
  NumberField,
  PanelHead,
  PropGrid,
  PropLabel,
  Segmented,
  Select,
  SliderField,
  Switch,
} from "@/kit";
import {
  ArrowDown,
  ArrowUp,
  FlipHorizontal,
  type IconType,
  LassoIcon,
  MaximizeIcon,
  MeshIcon,
  MoveIcon,
  RotateCcw,
  RotateCw,
  ShearIcon,
  Sparkles,
  Trash2,
  XIcon,
} from "@/kit/icons";
import { cn } from "@/lib/utils";
import { BACKDROPS, type Backdrop } from "../../shared/canvas/CanvasViewport";
import { partName } from "../animate/words";
import { maskCuts, OTHER_WORDS, type Other } from "./others";
import {
  BLENDS,
  blendOf,
  type Change,
  flippedUpsideDown,
  isPlaced,
  type PieceBlend,
  type ScenePiece,
} from "./scene";

type Reference = "grey" | "colour" | "off";

/**
 * Build's right panel while the Reference (the bottom layer) is picked: how it is shown.
 */
export function SceneInspector({
  reference,
  referenceName,
  referenceUrl,
  referencePath,
  fade,
  onReference,
  onFade,
  onCutNew,
}: {
  reference: Reference;
  referenceName: string;
  referenceUrl: string;
  /** The picture's project path. */
  referencePath: string;
  /** How strongly the Reference shows, 0–100. */
  fade: number;
  onReference: (r: Reference) => void;
  onFade: (fade: number) => void;
  /** Cuts a new layer out of the Reference. */
  onCutNew: () => void;
}) {
  return (
    <Panel title="Reference" drag={`file:${referencePath}`}>
      <InspectorSection title="Picture">
        <div
          className="flex items-center gap-3 px-2.5 pb-2.5"
          {...dragRef(`file:${referencePath}`, referenceName)}
        >
          <span className="checker grid size-14 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-small)] border border-line">
            <img
              src={referenceUrl}
              alt=""
              draggable={false}
              className="max-h-12 max-w-12 object-contain"
            />
          </span>
          <span className="grid min-w-0 text-xs">
            <span className="truncate text-fg capitalize">
              {referenceName.replaceAll("_", " ")}
            </span>
            <span className="text-faint">Changes with the pose tab</span>
          </span>
        </div>
      </InspectorSection>
      <InspectorSection title="Look">
        <PropGrid className="px-2.5 pb-2.5">
          <PropLabel>Show</PropLabel>
          <Segmented
            size="sm"
            label="How the Reference shows"
            value={reference}
            onChange={onReference}
            options={[
              { value: "grey", label: "Grey" },
              { value: "colour", label: "Colour" },
              { value: "off", label: "Hidden" },
            ]}
          />
          <PropLabel>Strength</PropLabel>
          <SliderField label="Strength" value={fade} min={5} max={100} onCommit={onFade} />
        </PropGrid>
        <p className="px-2.5 pb-2.5 text-2xs text-faint">
          Always the bottom layer: tools never change it.
        </p>
      </InspectorSection>
      <InspectorSection title="New layer">
        <div className="px-2.5 pb-2.5">
          <Button size="sm" icon={LassoIcon} className="w-full" onClick={onCutNew}>
            Cut a new layer from it
          </Button>
        </div>
      </InspectorSection>
    </Panel>
  );
}

const r = Math.round;

/** What can be done to the picked layers from their panel. */
export interface LayerActions {
  locked: boolean;
  mirrored: boolean;
  onTurn: (by: number) => void;
  onMirror: () => void;
  onFlip: () => void;
  /** Moves it forward (1) or back (-1). */
  onStep: (by: 1 | -1) => void;
  canForward: boolean;
  canBackward: boolean;
  onRedraw: () => void;
  onRemove: () => void;
}

/** The panel head's buttons for the picked layers: redraw with the agent, delete. */
function HeadButtons({ actions }: { actions: LayerActions }) {
  return (
    <>
      <IconButton
        size="sm"
        icon={Sparkles}
        label="Redraw with the agent"
        onClick={actions.onRedraw}
      />
      <IconButton
        size="sm"
        icon={Trash2}
        label="Delete"
        shortcut="Delete"
        onClick={actions.onRemove}
      />
    </>
  );
}

/** A transform row's name with its icon, like Spine's. */
function Label({
  icon: Icon,
  title,
  children,
}: {
  icon: IconType;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <PropLabel title={title}>
      <span className="flex items-center gap-1.5">
        <Icon aria-hidden className="size-3.5 shrink-0" />
        {children}
      </span>
    </PropLabel>
  );
}

/** Quick turns by a quarter, beside the Turn number. */
function QuarterTurns({ actions }: { actions: Pick<LayerActions, "locked" | "onTurn"> }) {
  return (
    <>
      <IconButton
        size="sm"
        icon={RotateCcw}
        label="Rotate left"
        disabled={actions.locked}
        onClick={() => actions.onTurn(-90)}
      />
      <IconButton
        size="sm"
        icon={RotateCw}
        label="Rotate right"
        disabled={actions.locked}
        onClick={() => actions.onTurn(90)}
      />
    </>
  );
}

/** Mirror (left to right) and upside down. */
function FlipButtons({
  actions,
}: {
  actions: Pick<LayerActions, "locked" | "mirrored" | "onMirror" | "onFlip">;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      <Button
        size="sm"
        icon={FlipHorizontal}
        className={cn("flex-1", actions.mirrored && "bg-selected text-fg")}
        aria-pressed={actions.mirrored}
        disabled={actions.locked}
        onClick={actions.onMirror}
      >
        Mirror
      </Button>
      <Button
        size="sm"
        icon={FlipHorizontal}
        className="flex-1 [&_svg]:rotate-90"
        disabled={actions.locked}
        onClick={actions.onFlip}
      >
        Upside down
      </Button>
    </div>
  );
}

/**
 * Build's right panel for the picked piece, everything it can do in one place (like Spine's): the
 * joint it moves with (the same as dragging it onto a joint in the list), where it sits, turns and
 * flips, its order, bend and blend. Redraw and Delete are in the head. Drawing tools are on the
 * canvas.
 */
export function PieceInspector(props: PieceProps & { actions: LayerActions }) {
  return (
    <Panel
      title={partName(props.piece.name)}
      drag={`part:${props.character}/${props.piece.name}`}
      actions={<HeadButtons actions={props.actions} />}
    >
      <PieceSections {...props} />
    </Panel>
  );
}

/** What the picked piece's sections show and change. */
export interface PieceProps {
  character: string;
  piece: ScenePiece;
  /** The joint it moves with now (the scene's, else the rig's guess). */
  joint: string | undefined;
  joints: string[];
  onJoint: (joint: string | undefined) => void;
  onChange: (change: Change<ScenePiece>) => void;
  /** A change shown while a number is scrubbed, before it is saved. */
  onLive: (change: Change<ScenePiece>) => void;
  onBlend: (blend: PieceBlend | undefined) => void;
  /** How it bends (absent until it is in the body: after Save). */
  bend?: BendInfo | undefined;
  /** Turns, flips and order (Redraw and Delete are the panel head's). */
  actions: Omit<LayerActions, "onRedraw" | "onRemove">;
  /** Show the Order section (Animate keys order in a move instead). */
  order?: boolean;
}

/** The picked piece's sections (Build's panel, and Animate's for a picked layer). */
export function PieceSections({
  piece,
  joint,
  joints,
  onJoint,
  onChange,
  onLive,
  onBlend,
  bend,
  actions,
  order = true,
}: PieceProps) {
  return (
    <>
      {joints.length ? (
        <InspectorSection title="Moves with">
          <div className="grid gap-1.5 px-2.5 pb-2.5">
            <Select
              size="sm"
              label="Moves with"
              value={joint ?? ""}
              onChange={(j) => onJoint(j || undefined)}
              options={[
                { value: "", label: "Not set" },
                ...joints.map((j) => ({ value: j, label: partName(j) })),
              ]}
            />
            <p className="text-2xs text-faint">Or drag it onto a joint in the list.</p>
          </div>
        </InspectorSection>
      ) : null}
      <InspectorSection title="Transform">
        {isPlaced(piece) ? (
          <PropGrid className="grid-cols-[88px_minmax(0,1fr)] px-2.5 pb-2.5">
            <Label icon={RotateCw} title="How far it is turned, in degrees">
              Rotate
            </Label>
            <div className="flex items-center gap-0.5">
              <NumberField
                label=""
                value={r(piece.rotate ?? 0)}
                suffix="°"
                className="min-w-0 flex-1"
                onCommit={(v) => onChange({ rotate: v || undefined })}
                onLive={(v) => onLive({ rotate: v || undefined })}
              />
              <QuarterTurns actions={actions} />
            </div>
            <Label icon={MoveIcon} title="Its centre, in pixels on the canvas">
              Translate
            </Label>
            <div className="grid grid-cols-1 gap-1 @[18rem]:grid-cols-2">
              <AxisField
                axis="x"
                value={r(piece.x)}
                onCommit={(x) => onChange({ x })}
                onLive={(x) => onLive({ x })}
              />
              <AxisField
                axis="y"
                value={r(piece.y)}
                onCommit={(y) => onChange({ y })}
                onLive={(y) => onLive({ y })}
              />
            </div>
            <Label icon={MaximizeIcon} title="Width and height: 1 is as drawn, below 0 flips it">
              Scale
            </Label>
            <div className="grid grid-cols-1 gap-1 @[18rem]:grid-cols-2">
              {(["x", "y"] as const).map((axis) => {
                const sx = piece.scale ?? 1;
                const sy = piece.scaleY ?? sx;
                // The file keeps sizes positive: a mirror is `flip`, and upside down is a mirror
                // turned half round, so a minus here sets those.
                const shown = axis === "x" ? (piece.flip ? -sx : sx) : sy;
                // `live`: a scrub still going (it turns upside down once, at its end).
                const size = (v: number, live = false): Change<ScenePiece> => {
                  const n = Math.max(0.01, Math.abs(v));
                  const [w, h] = axis === "x" ? [n, sy] : [sx, n];
                  const change: Change<ScenePiece> = {
                    scale: w === 1 ? undefined : w,
                    scaleY: h === w ? undefined : h,
                  };
                  if (axis === "x" && v < 0 !== Boolean(piece.flip))
                    return { ...change, flip: piece.flip ? undefined : true };
                  if (axis === "y" && v < 0 && !live)
                    return { ...change, ...flippedUpsideDown(piece) };
                  return change;
                };
                return (
                  <AxisField
                    key={axis}
                    axis={axis}
                    value={Math.round(shown * 100) / 100}
                    step={0.01}
                    onCommit={(v) => onChange(size(v))}
                    onLive={(v) => onLive(size(v, true))}
                  />
                );
              })}
            </div>
            <Label icon={ShearIcon} title="Leans it sideways, in degrees">
              Shear
            </Label>
            <NumberField
              label=""
              value={r(piece.shear ?? 0)}
              min={-80}
              max={80}
              suffix="°"
              onCommit={(v) => onChange({ shear: v || undefined })}
              onLive={(v) => onLive({ shear: v || undefined })}
            />
            <Label icon={FlipHorizontal}>Flip</Label>
            <FlipButtons actions={actions} />
          </PropGrid>
        ) : (
          <p className="px-2.5 pb-2.5 text-xs text-muted">
            {piece.image
              ? "Not on the canvas yet: drag it onto a joint in the list or onto the canvas."
              : "Not drawn yet."}
          </p>
        )}
      </InspectorSection>
      {order && isPlaced(piece) ? (
        <InspectorSection title="Order">
          <div className="flex gap-1 px-2.5 pb-2.5">
            <Button
              size="sm"
              icon={ArrowUp}
              className="flex-1"
              title="Bring forward ( ] )"
              disabled={!actions.canForward}
              onClick={() => actions.onStep(1)}
            >
              Forward
            </Button>
            <Button
              size="sm"
              icon={ArrowDown}
              className="flex-1"
              title="Send backward ( [ )"
              disabled={!actions.canBackward}
              onClick={() => actions.onStep(-1)}
            >
              Back
            </Button>
          </div>
        </InspectorSection>
      ) : null}
      {bend ? <BendSection {...bend} /> : null}
      <BlendSection pieces={[piece]} onBlend={onBlend} />
    </>
  );
}

/** What the Bend section shows and changes. */
export interface BendInfo {
  /** The joints it bends with, in order (one: it moves stiff with it). */
  joints: string[];
  /** The joint it moves with (always kept). */
  own: string;
  /** Every joint it could bend with. */
  all: string[];
  /** Mesh points, when it has a mesh. */
  points: number | null;
  /** The Bend tool is on. */
  editing: boolean;
  onJoints: (joints: string[]) => void;
  onEdit: () => void;
  /** Makes the mesh again from the picture (hand edits go). */
  onAuto: () => void;
  /** The layer whose mesh it uses (`meshOf`), or null: its own. */
  shared: string | null;
  /** Layers whose mesh it could use. */
  sources: string[];
  onShare: (from: string | null) => void;
  /** Painting weights: the joints whose pull can be painted, and the one picked. */
  paint: { joints: string[]; joint: string | null; onJoint: (j: string) => void } | null;
}

/**
 * The joints a layer bends with: one moves it stiff, two or more bend its picture over them (the
 * engine meshes and weights it). Edit mesh opens the Bend tool on the canvas.
 */
function BendSection({
  joints,
  own,
  all,
  points,
  editing,
  onJoints,
  onEdit,
  onAuto,
  shared,
  sources,
  onShare,
  paint,
}: BendInfo) {
  const left = all.filter((j) => !joints.includes(j));
  const bendy = joints.length >= 2;
  const share =
    (sources.length || shared) && !paint ? (
      <Select
        size="sm"
        label="Use the mesh of"
        value={shared ?? OWN}
        onChange={(v) => onShare(v === OWN ? null : v)}
        options={[
          { value: OWN, label: "Its own mesh" },
          ...[...new Set([...(shared ? [shared] : []), ...sources])].map((p) => ({
            value: p,
            label: `Mesh of ${p}`,
          })),
        ]}
      />
    ) : null;
  if (shared && !paint)
    return (
      <InspectorSection
        title="Bend"
        meta={
          points ? <span className="ml-auto text-2xs text-faint">{points} points</span> : undefined
        }
      >
        <div className="grid gap-1.5 px-2.5 pb-2.5">
          {share}
          <p className="text-2xs text-faint">
            {points
              ? `Bends with the mesh of ${shared}: only the picture differs. Editing it changes both.`
              : `${shared} has no mesh, so this moves stiff with its joint.`}
          </p>
          {points ? (
            <Button size="sm" icon={MeshIcon} disabled={editing} onClick={onEdit}>
              {editing ? "Editing on the canvas" : "Edit mesh"}
            </Button>
          ) : null}
        </div>
      </InspectorSection>
    );
  // Painting: every joint the mesh can be pulled by, picked by a click.
  const rows = paint ? paint.joints : joints;
  return (
    <InspectorSection
      title="Bend"
      meta={
        points ? <span className="ml-auto text-2xs text-faint">{points} points</span> : undefined
      }
    >
      <div className="grid gap-1.5 px-2.5 pb-2.5">
        <p className="text-2xs text-faint">
          {paint
            ? "Pick the joint to paint, then drag on the mesh:"
            : bendy
              ? "Bends with these joints:"
              : "Moves stiff with its joint. Add a joint to bend it."}
        </p>
        <ul className="grid gap-0.5">
          {rows.map((j) => {
            const on = paint?.joint === j;
            return (
              <li
                key={j}
                className={cn(
                  "flex h-7 items-center gap-2 rounded-[var(--radius-small)] pr-0.5 text-xs text-fg",
                  on ? "bg-selected" : "bg-surface-2",
                )}
              >
                {paint ? (
                  <button
                    type="button"
                    aria-pressed={on}
                    className="h-full min-w-0 flex-1 truncate pl-2 text-left"
                    onClick={() => paint.onJoint(j)}
                  >
                    {partName(j)}
                  </button>
                ) : (
                  <span className="min-w-0 flex-1 truncate pl-2">{partName(j)}</span>
                )}
                {j === own ? (
                  <span className="pr-1.5 text-2xs text-faint">moves with</span>
                ) : !joints.includes(j) ? (
                  <span className="pr-1.5 text-2xs text-faint" title="The mesh listens to it">
                    in mesh
                  </span>
                ) : (
                  <IconButton
                    size="sm"
                    icon={XIcon}
                    label={`Stop bending with ${partName(j)}`}
                    onClick={() => onJoints(joints.filter((x) => x !== j))}
                  />
                )}
              </li>
            );
          })}
        </ul>
        {left.length && !paint ? (
          <Select
            size="sm"
            label="Add a joint to bend with"
            value={ADD}
            onChange={(j) => j !== ADD && onJoints([...joints, j])}
            options={[
              { value: ADD, label: "Add a joint…" },
              ...left.map((j) => ({ value: j, label: partName(j) })),
            ]}
          />
        ) : null}
        {bendy || points ? (
          <div className="flex gap-1">
            {points ? (
              <Button
                size="sm"
                icon={MeshIcon}
                className="flex-1"
                disabled={editing}
                onClick={onEdit}
              >
                {editing ? "Editing on the canvas" : "Edit mesh"}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant={points ? "ghost" : undefined}
              className={points ? "shrink-0" : "flex-1"}
              title="Make the mesh again from the picture (hand edits go; Undo brings them back)"
              onClick={onAuto}
            >
              {points ? "Auto" : "Make mesh"}
            </Button>
          </div>
        ) : null}
        {share}
      </div>
    </InspectorSection>
  );
}

/** The add-a-joint list's resting choice. */
const ADD = "__add_joint__";
/** The mesh list's choice for the layer's own mesh. */
const OWN = "__own_mesh__";

/** Build's right panel while several layers are picked: what they share. */
export function LayersInspector({
  pieces,
  onBlend,
  actions,
}: {
  pieces: ScenePiece[];
  onBlend: (blend: PieceBlend | undefined) => void;
  actions: LayerActions;
}) {
  return (
    <Panel title={`${pieces.length} layers`} actions={<HeadButtons actions={actions} />}>
      <InspectorSection title="Transform">
        <PropGrid className="grid-cols-[88px_minmax(0,1fr)] px-2.5 pb-2.5">
          <Label icon={RotateCw}>Rotate</Label>
          <div className="flex gap-0.5">
            <QuarterTurns actions={actions} />
          </div>
          <Label icon={FlipHorizontal}>Flip</Label>
          <FlipButtons actions={actions} />
        </PropGrid>
      </InspectorSection>
      <BlendSection pieces={pieces} onBlend={onBlend} />
    </Panel>
  );
}

/** How the picked layers mix with what is under them (in the game too, after Save). */
function BlendSection({
  pieces,
  onBlend,
}: {
  pieces: ScenePiece[];
  onBlend: (blend: PieceBlend | undefined) => void;
}) {
  const now = blendOf(pieces);
  return (
    <InspectorSection title="Blend">
      <PropGrid className="px-2.5 pb-2.5">
        <PropLabel title="How the layer mixes with what is under it">Mode</PropLabel>
        <Select
          size="sm"
          label="Blend mode"
          value={now}
          onChange={(v) => v !== "mixed" && onBlend(v === "normal" ? undefined : v)}
          options={[
            ...(now === "mixed" ? [{ value: "mixed" as const, label: "Mixed" }] : []),
            ...BLENDS.map((b) => ({ value: b.value, label: b.label })),
          ]}
        />
      </PropGrid>
    </InspectorSection>
  );
}

/** Build's right panel with nothing picked: the canvas's size and background. */
export function CanvasInspector({
  size,
  onSize,
  backdrop,
  onBackdrop,
  snap,
  onSnap,
  counts,
}: {
  size: [number, number];
  onSize: (size: [number, number]) => void;
  backdrop: Backdrop;
  onBackdrop: (b: Backdrop) => void;
  /** Layer drags land on whole pixels. */
  snap: boolean;
  onSnap: (on: boolean) => void;
  /** The body's joints, layers and mesh points (`null`: no body yet). */
  counts: { joints: number; layers: number; points: number } | null;
}) {
  return (
    <Panel title="Canvas">
      <InspectorSection title="Canvas">
        <PropGrid className="px-2.5 pb-2.5">
          <PropLabel>Size</PropLabel>
          <CanvasSize size={size} onChange={onSize} />
          <PropLabel title="Behind the canvas while you work; not part of the character">
            Background
          </PropLabel>
          <Select
            size="sm"
            label="Canvas background"
            value={backdrop}
            onChange={onBackdrop}
            options={BACKDROPS.map((b) => ({
              value: b.value,
              label: (
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className={cn("size-3 rounded-full border border-line-2", b.className)}
                  />
                  {b.label}
                </span>
              ),
            }))}
          />
          <PropLabel title="Dragged and nudged layers land on whole pixels">
            Snap to pixels
          </PropLabel>
          <span className="flex justify-end">
            <Switch checked={snap} onChange={onSnap} label="Snap to pixels" />
          </span>
        </PropGrid>
        {counts ? (
          <p className="px-2.5 pb-2.5 text-2xs text-faint">
            {counts.joints} joints · {counts.layers} layers · {counts.points} points
          </p>
        ) : null}
      </InspectorSection>
      <p className="px-3 py-3 text-xs leading-relaxed text-muted">
        Pick a piece to choose the joint it moves with and where it sits, or drag on empty canvas to
        pick every piece in a box. Drop your own pictures in the list's Pictures.
      </p>
    </Panel>
  );
}

/** The canvas size, width × height, typed or scrubbed. */
function CanvasSize({
  size,
  onChange,
}: {
  size: [number, number];
  onChange: (size: [number, number]) => void;
}) {
  const set = (i: 0 | 1, v: number) => {
    const n = Math.max(16, Math.min(8192, Math.round(v)));
    if (n === size[i]) return;
    onChange(i === 0 ? [n, size[1]] : [size[0], n]);
  };
  return (
    <div className="flex items-center gap-1" title="Canvas size">
      <NumberField label="W" min={16} max={8192} value={size[0]} onCommit={(v) => set(0, v)} />
      <span className="text-2xs text-faint">×</span>
      <NumberField label="H" min={16} max={8192} value={size[1]} onCommit={(v) => set(1, v)} />
    </div>
  );
}

function Panel({
  title,
  drag,
  actions,
  children,
}: {
  title: string;
  /** What its head drags into Ask Agent as. */
  drag?: string;
  /** Buttons at the right of its head. */
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHead
        className="h-10"
        title={
          <span className="first-letter:uppercase" {...(drag ? dragRef(drag, title) : {})}>
            {title}
          </span>
        }
        actions={actions}
      />
      <div className="@container min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}

/** Build's right panel for a picked hit box, mask or point: its name, joint and settings. */
export function OtherInspector({
  item,
  body,
  onRename,
  onChange,
  onDelete,
}: {
  item: Other;
  body: BodyFile;
  onRename: (typed: string) => void;
  onChange: (
    change: {
      joint?: string;
      from?: string;
      end?: string | undefined;
      rotate?: number;
    },
    live?: boolean,
  ) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(item.name);
  useEffect(() => setName(item.name), [item.name]);
  const layers = [...body.pieces]
    .reverse()
    .map((p) => ({ value: p.name, label: partName(p.name) }));
  const done = () => {
    if (name.trim() && name !== item.name) onRename(name);
    else setName(item.name);
  };
  return (
    <Panel title={`${OTHER_WORDS[item.kind]}: ${partName(item.name)}`}>
      <InspectorSection title="Name">
        <div className="grid gap-1.5 px-2.5 pb-2.5">
          <Input
            aria-label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={done}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              else if (e.key === "Escape") setName(item.name);
            }}
            className="h-7"
          />
          <p className="text-2xs text-faint">
            {item.kind === "hitbox"
              ? "The game finds this hit box by its name."
              : item.kind === "point"
                ? "The game finds this point by its name (to spawn shots or effects there)."
                : "Layers from the first to the last show only inside the shape."}
          </p>
        </div>
      </InspectorSection>
      <InspectorSection title="Moves with">
        <div className="px-2.5 pb-2.5">
          <Select
            size="sm"
            label="Moves with"
            value={item.joint}
            onChange={(joint) => onChange({ joint })}
            options={body.joints.map((j) => ({ value: j.name, label: partName(j.name) }))}
          />
        </div>
      </InspectorSection>
      {item.kind === "mask" ? (
        <InspectorSection title="Cuts">
          <PropGrid className="px-2.5 pb-2.5">
            <PropLabel title="The first layer (from the back) that shows only inside the shape">
              First
            </PropLabel>
            <Select
              size="sm"
              label="First layer"
              value={item.from}
              onChange={(from) => onChange({ from })}
              options={layers}
            />
            <PropLabel title="The last layer it cuts (in front of the first)">Last</PropLabel>
            <Select
              size="sm"
              label="Last layer"
              value={item.end ?? item.from}
              onChange={(end) => onChange({ end: end === item.from ? undefined : end })}
              options={layers}
            />
          </PropGrid>
          <p className="px-2.5 pb-2.5 text-2xs text-faint">
            Cuts{" "}
            {maskCuts(body, item)
              .map((n) => partName(n))
              .join(", ") || "nothing"}
            .
          </p>
        </InspectorSection>
      ) : null}
      {item.kind === "point" ? (
        <InspectorSection title="Place">
          <PropGrid className="px-2.5 pb-2.5">
            <PropLabel>Position</PropLabel>
            <span className="text-xs text-muted">
              {Math.round(item.at[0])}, {Math.round(item.at[1])}
            </span>
            <PropLabel title="Where it points: 0 is right, 90 up">Direction</PropLabel>
            <NumberField
              label=""
              value={Math.round(item.rotate ?? 0)}
              suffix="°"
              onCommit={(rotate) => onChange({ rotate })}
              onLive={(rotate) => onChange({ rotate }, true)}
            />
          </PropGrid>
        </InspectorSection>
      ) : (
        <p className="px-2.5 py-2 text-2xs text-faint">
          {item.polygon.length} corners. Drag a corner to move it, press an edge to add one,
          double-click a corner to take it away, drag inside to move it all.
          {item.kind === "hitbox" ? " In a move, the Bend tool keys its corners." : ""}
        </p>
      )}
      <div className="px-2.5 py-2">
        <Button size="sm" variant="ghost" icon={Trash2} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </Panel>
  );
}
