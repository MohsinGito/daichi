import { dragRef } from "@/data/attach";
import {
  AxisField,
  Button,
  IconButton,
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
import { LassoIcon, MeshIcon, XIcon } from "@/kit/icons";
import { cn } from "@/lib/utils";
import { BACKDROPS, type Backdrop } from "../../shared/canvas/CanvasViewport";
import { partName } from "../animate/words";
import { BLENDS, blendOf, type Change, isPlaced, type PieceBlend, type ScenePiece } from "./scene";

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

/**
 * Build's right panel for the picked piece: the joint it moves with (the same as dragging it onto
 * a joint in the list) and where it sits. Its other tools are on the canvas.
 */
export function PieceInspector({
  character,
  piece,
  joint,
  joints,
  onJoint,
  onChange,
  onBlend,
  bend,
}: {
  character: string;
  piece: ScenePiece;
  /** The joint it moves with now (the scene's, else the rig's guess). */
  joint: string | undefined;
  joints: string[];
  onJoint: (joint: string | undefined) => void;
  onChange: (change: Change<ScenePiece>) => void;
  onBlend: (blend: PieceBlend | undefined) => void;
  /** How it bends (absent until it is in the body: after Save). */
  bend?: BendInfo | undefined;
}) {
  return (
    <Panel title={partName(piece.name)} drag={`part:${character}/${piece.name}`}>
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
      <InspectorSection title="Place">
        {isPlaced(piece) ? (
          <PropGrid className="px-2.5 pb-2.5">
            <PropLabel title="Its centre, in pixels on the canvas">Position</PropLabel>
            <div className="grid grid-cols-2 gap-1">
              <AxisField axis="x" value={r(piece.x)} onCommit={(x) => onChange({ x })} />
              <AxisField axis="y" value={r(piece.y)} onCommit={(y) => onChange({ y })} />
            </div>
            <PropLabel>Turn</PropLabel>
            <NumberField
              label=""
              value={r(piece.rotate ?? 0)}
              suffix="°"
              onCommit={(v) => onChange({ rotate: v || undefined })}
            />
            <PropLabel>Size</PropLabel>
            <NumberField
              label=""
              value={r((piece.scale ?? 1) * 100)}
              min={1}
              suffix="%"
              onCommit={(v) => onChange({ scale: v === 100 ? undefined : v / 100 })}
            />
          </PropGrid>
        ) : (
          <p className="px-2.5 pb-2.5 text-xs text-muted">
            {piece.image
              ? "Not on the canvas yet: drag it onto a joint in the list or onto the canvas."
              : "Not drawn yet."}
          </p>
        )}
      </InspectorSection>
      {bend ? <BendSection {...bend} /> : null}
      <BlendSection pieces={[piece]} onBlend={onBlend} />
    </Panel>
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
  paint,
}: BendInfo) {
  const left = all.filter((j) => !joints.includes(j));
  const bendy = joints.length >= 2;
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
      </div>
    </InspectorSection>
  );
}

/** The add-a-joint list's resting choice. */
const ADD = "__add_joint__";

/** Build's right panel while several layers are picked: what they share. */
export function LayersInspector({
  pieces,
  onBlend,
}: {
  pieces: ScenePiece[];
  onBlend: (blend: PieceBlend | undefined) => void;
}) {
  return (
    <Panel title={`${pieces.length} layers`}>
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
  children,
}: {
  title: string;
  /** What its head drags into Ask Agent as. */
  drag?: string;
  children: React.ReactNode;
}) {
  return (
    <aside className="flex w-64 shrink-0 flex-col border-l border-line">
      <PanelHead
        className="h-10"
        title={
          <span className="first-letter:uppercase" {...(drag ? dragRef(drag, title) : {})}>
            {title}
          </span>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </aside>
  );
}
