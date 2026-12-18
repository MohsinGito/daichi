import { useEffect, useState } from "react";
import { Button, ColorPicker, IconButton, Menu, NumberField, Popover, SliderField } from "@/kit";
import {
  ArrowDown,
  ArrowUp,
  BoneIcon,
  BrushIcon,
  CropFrameIcon,
  CrosshairIcon,
  EraserIcon,
  FlipHorizontal,
  HistoryIcon,
  type IconType,
  LassoIcon,
  MoveIcon,
  PointerIcon,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trash2,
} from "@/kit/icons";
import type { RigTool } from "./Joints";
import {
  type BrushSettings,
  type BrushTool,
  isBrush,
  MAX_BRUSH,
  type PaintTool,
} from "./ScenePaint";

const TOOLS: { tool: PaintTool; icon: IconType; label: string; key: string }[] = [
  { tool: "draw", icon: BrushIcon, label: "Brush", key: "B" },
  { tool: "erase", icon: EraserIcon, label: "Eraser", key: "E" },
  { tool: "restore", icon: HistoryIcon, label: "Restore: paint the picture back", key: "R" },
  { tool: "crop", icon: CropFrameIcon, label: "Crop: drag the box's edges", key: "C" },
  { tool: "cut", icon: LassoIcon, label: "Cut: draw around the part to keep", key: "T" },
];

/** Where each part bends (on the drawing), then how the character stands (Turn, Shift). */
const JOINT_TOOLS: { tool: RigTool; icon: IconType; label: string; key?: string }[] = [
  { tool: "joints", icon: CrosshairIcon, label: "Joints: drag where each part bends", key: "J" },
  { tool: "turn", icon: RotateCw, label: "Turn: how it stands before any move" },
  { tool: "shift", icon: MoveIcon, label: "Shift: how it stands before any move" },
];

const rule = <span aria-hidden className="my-0.5 h-px w-5 shrink-0 bg-line" />;

/** What the palette can do to the picked layer (none while a picture tool is open). */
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
  /** The body's joints and the one it moves with (none when the body has no joints). */
  joints: string[];
  joint: string | undefined;
  onJoint: (joint: string | undefined) => void;
  onRedraw: () => void;
  onRemove: () => void;
}

/**
 * The Scene's tools, top left like Photoshop's: move, the brushes, crop and cut, then what the
 * picked layer can do.
 */
export function ToolPalette({
  tool,
  rigTool,
  canEdit,
  hasJoints,
  layer,
  onTool,
  onRigTool,
  onMove,
}: {
  tool: PaintTool | null;
  rigTool: RigTool | null;
  /** Whether the picked layer's picture can be changed (one placed, unlocked layer). */
  canEdit: boolean;
  /** Whether the body has joints to pose. */
  hasJoints: boolean;
  layer: LayerActions | null;
  onTool: (tool: PaintTool) => void;
  onRigTool: (tool: RigTool) => void;
  /** Back to moving layers (an open picture is kept). */
  onMove: () => void;
}) {
  const side = "right" as const;
  return (
    <>
      <IconButton
        icon={PointerIcon}
        label="Move"
        shortcut="V"
        active={!tool && !rigTool}
        tooltipSide={side}
        onClick={onMove}
      />
      {TOOLS.map((t) => (
        <IconButton
          key={t.tool}
          icon={t.icon}
          label={t.label}
          shortcut={t.key}
          active={tool === t.tool}
          // With nothing picked, the cut makes a new layer from the Reference.
          disabled={!canEdit && !(t.tool === "cut" && !layer)}
          tooltipSide={side}
          onClick={() => onTool(t.tool)}
        />
      ))}
      {rule}
      {JOINT_TOOLS.map((t) => (
        <IconButton
          key={t.tool}
          icon={t.icon}
          label={t.label}
          {...(t.key ? { shortcut: t.key } : {})}
          active={rigTool === t.tool}
          disabled={!hasJoints}
          tooltipSide={side}
          onClick={() => onRigTool(t.tool)}
        />
      ))}
      {layer && !tool ? (
        <>
          {rule}
          <IconButton
            icon={RotateCcw}
            label="Rotate left"
            disabled={layer.locked}
            tooltipSide={side}
            onClick={() => layer.onTurn(-90)}
          />
          <IconButton
            icon={RotateCw}
            label="Rotate right"
            disabled={layer.locked}
            tooltipSide={side}
            onClick={() => layer.onTurn(90)}
          />
          <IconButton
            icon={FlipHorizontal}
            label="Mirror"
            active={layer.mirrored}
            disabled={layer.locked}
            tooltipSide={side}
            onClick={layer.onMirror}
          />
          <IconButton
            icon={FlipHorizontal}
            className="[&_svg]:rotate-90"
            label="Flip upside down"
            disabled={layer.locked}
            tooltipSide={side}
            onClick={layer.onFlip}
          />
          {rule}
          <IconButton
            icon={ArrowUp}
            label="Bring forward"
            shortcut="]"
            disabled={!layer.canForward}
            tooltipSide={side}
            onClick={() => layer.onStep(1)}
          />
          <IconButton
            icon={ArrowDown}
            label="Send backward"
            shortcut="["
            disabled={!layer.canBackward}
            tooltipSide={side}
            onClick={() => layer.onStep(-1)}
          />
          {rule}
          {layer.joints.length ? (
            <Menu
              align="start"
              trigger={
                <IconButton
                  icon={BoneIcon}
                  label={
                    layer.joint ? `Moves with ${layer.joint.replaceAll("_", " ")}` : "Moves with"
                  }
                  tooltipSide={side}
                />
              }
              items={[
                {
                  label: "Not set",
                  checked: !layer.joint,
                  onSelect: () => layer.onJoint(undefined),
                },
              ]}
              list={layer.joints.map((j) => ({
                id: j,
                label: j.replaceAll("_", " "),
                checked: layer.joint === j,
                onSelect: () => layer.onJoint(j),
              }))}
            />
          ) : null}
          <IconButton
            icon={Sparkles}
            label="Redraw with the agent"
            tooltipSide={side}
            onClick={layer.onRedraw}
          />
          <IconButton
            icon={Trash2}
            label="Delete"
            shortcut="Delete"
            tooltipSide={side}
            onClick={layer.onRemove}
          />
        </>
      ) : null}
    </>
  );
}

/**
 * The bar over the canvas while a picture tool is open, like Photoshop's options bar: the open
 * tool's settings. Save (top right) keeps the picture.
 */
export function SceneTools({
  tool,
  brush,
  color,
  swatches,
  picking,
  sample,
  onBrush,
  onColor,
  onPicking,
  onApply,
}: {
  tool: PaintTool;
  /** The open brush tool's settings. */
  brush: BrushSettings;
  color: string;
  /** Colours to pick from: the newest first. */
  swatches: string[];
  onBrush: (change: Partial<BrushSettings>) => void;
  /** `live`: a pick still in progress (a drag in the picker). */
  onColor: (color: string, live?: boolean) => void;
  /** The eyedropper is on: the next press on the canvas takes the colour there. */
  picking: boolean;
  /** The colour under the eyedropper now. */
  sample: string | null;
  onPicking: (on: boolean) => void;
  /** Applies the crop box. */
  onApply: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-0.5 px-1">
      {isBrush(tool) ? (
        <BrushOptions
          tool={tool}
          brush={brush}
          color={color}
          swatches={swatches}
          picking={picking}
          sample={sample}
          onBrush={onBrush}
          onColor={onColor}
          onPicking={onPicking}
        />
      ) : tool === "crop" ? (
        <>
          <span className="truncate px-1 text-xs text-faint">Drag the box's edges</span>
          <Button size="sm" variant="primary" className="ml-1" onClick={onApply}>
            Apply
          </Button>
        </>
      ) : (
        <span className="truncate px-1 text-xs text-faint">Draw around the part to keep</span>
      )}
    </div>
  );
}

function BrushOptions({
  tool,
  brush,
  color,
  swatches,
  picking,
  sample,
  onBrush,
  onColor,
  onPicking,
}: {
  tool: BrushTool;
  brush: BrushSettings;
  color: string;
  swatches: string[];
  picking: boolean;
  sample: string | null;
  onBrush: (change: Partial<BrushSettings>) => void;
  onColor: (color: string, live?: boolean) => void;
  onPicking: (on: boolean) => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {tool === "draw" ? (
        <ColourPick
          color={color}
          swatches={swatches}
          picking={picking}
          sample={sample}
          onColor={onColor}
          onPicking={onPicking}
        />
      ) : null}
      <div className="flex w-48 min-w-24 items-center gap-1.5" title="Size: [ and ] change it">
        <span className="text-2xs font-semibold text-faint">Size</span>
        <div className="min-w-0 flex-1">
          <SliderField
            label="Size"
            value={brush.size}
            min={1}
            max={MAX_BRUSH}
            curve
            onCommit={(size) => onBrush({ size })}
          />
        </div>
      </div>
      <NumberField
        label="Hardness"
        suffix="%"
        min={0}
        max={100}
        value={brush.hardness}
        onCommit={(hardness) => onBrush({ hardness })}
        className="w-28 shrink-0"
      />
      <NumberField
        label="Opacity"
        suffix="%"
        min={1}
        max={100}
        value={brush.opacity}
        onCommit={(opacity) => onBrush({ opacity })}
        className="w-28 shrink-0"
      />
    </div>
  );
}

/**
 * The brush's colour: a swatch that opens the picker (any colour, its code, recent colours, an
 * eyedropper). While the eyedropper is over the canvas, both show the colour under it.
 */
function ColourPick({
  color,
  swatches,
  picking,
  sample,
  onColor,
  onPicking,
}: {
  color: string;
  swatches: string[];
  picking: boolean;
  sample: string | null;
  onColor: (color: string, live?: boolean) => void;
  onPicking: (on: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const shown = sample ?? color;
  // The paint surface keeps its presses to itself, so the popover never hears them: a press on
  // it that starts a stroke closes the picker here; one that takes a colour leaves it open.
  useEffect(() => {
    if (!open || picking) return;
    const away = (e: PointerEvent) => {
      if (!e.altKey && (e.target as Element | null)?.closest?.("[data-paint]")) setOpen(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open, picking]);
  return (
    <Popover
      open={open}
      onOpenChange={(now) => {
        setOpen(now);
        // The eyedropper lives in the picker: closing it (Esc, a click elsewhere) ends it too.
        if (!now) onPicking(false);
      }}
      side="bottom"
      align="start"
      className="w-56 p-2.5"
      trigger={
        <button
          type="button"
          aria-label="Brush colour"
          title="Brush colour"
          className="size-6 shrink-0 cursor-pointer rounded-[var(--radius-control)] border border-line-2 shadow-raised transition-transform duration-[var(--dur-fast)] hover:scale-105"
          style={{ background: shown }}
        />
      }
    >
      <ColorPicker
        value={shown}
        swatches={swatches.slice(0, 12)}
        onChange={(c) => onColor(c, true)}
        onCommit={(c) => onColor(c)}
        eyedropping={picking}
        onEyedropper={() => onPicking(!picking)}
      />
    </Popover>
  );
}
