import type { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture";
import type { Button } from "@babylonjs/gui/2D/controls/button";
import { Control } from "@babylonjs/gui/2D/controls/control";
import type { Rectangle } from "@babylonjs/gui/2D/controls/rectangle";
import type { TextBlock } from "@babylonjs/gui/2D/controls/textBlock";

export const INK = "#43264f";
export const CREAM = "#fff6ea";
export const CORAL = "#f0644f";
export const TEAL = "#1fae9f";

/** A screen over the course. */
export interface Screen {
  readonly root: Control;
  /** Once for each picture. */
  update?(dt: number): void;
}

/** Sizes are for a phone lying down, 460 high, or standing, 420 wide; bigger pictures get more. */
export function fit(ui: AdvancedDynamicTexture): void {
  const { width, height } = ui.getSize();
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  ui.useSmallestIdeal = true;
  ui.idealWidth = Math.max(420, width / ratio / 1.6);
  ui.idealHeight = Math.max(460, height / ratio / 1.6);
}

export const upright = (ui: AdvancedDynamicTexture) => ui.getSize().width < ui.getSize().height;

/** Light words that can be read on anything. */
export function words(text: TextBlock, size: number, color = "white"): void {
  text.fontFamily = "Fredoka";
  text.fontWeight = "600";
  text.fontSize = size;
  text.color = color;
  if (color === "white") {
    text.outlineColor = INK;
    text.outlineWidth = Math.max(4, size / 7);
  }
}

export function button(it: Button, color = CORAL, press: () => void): void {
  it.background = color;
  it.thickness = 0;
  it.cornerRadius = 16;
  it.shadowColor = "#43264f55";
  it.shadowOffsetY = 4;
  it.shadowBlur = 6;
  if (it.textBlock) words(it.textBlock, 22, CREAM);
  it.pointerEnterAnimation = () => (it.scaleX = it.scaleY = 1.04);
  it.pointerOutAnimation = () => (it.scaleX = it.scaleY = 1);
  it.pointerDownAnimation = () => (it.scaleX = it.scaleY = 0.95);
  it.pointerUpAnimation = () => (it.scaleX = it.scaleY = 1);
  it.onPointerUpObservable.add(press);
}

export function card(it: Rectangle): void {
  it.background = CREAM;
  it.thickness = 0;
  it.cornerRadius = 26;
  it.shadowColor = "#43264f66";
  it.shadowOffsetY = 8;
  it.shadowBlur = 22;
}

/** Puts it in a corner or along a side: `"top left"`. */
export function put(it: Control, where: string, left = 0, top = 0): void {
  const has = (word: string, yes: number, other: number) => (where.includes(word) ? yes : other);
  it.horizontalAlignment = has("left", 0, has("right", 1, Control.HORIZONTAL_ALIGNMENT_CENTER));
  it.verticalAlignment = has("top", 0, has("bottom", 1, Control.VERTICAL_ALIGNMENT_CENTER));
  it.left = `${left}px`;
  it.top = `${top}px`;
}

/** `63.42` as `1:03.4`. */
export function clock(seconds: number): string {
  const tenths = Math.floor(seconds * 10 + 1e-6);
  const rest = `${Math.floor((tenths % 600) / 10)}.${tenths % 10}`;
  return tenths < 600 ? rest : `${Math.floor(tenths / 600)}:${rest.padStart(4, "0")}`;
}
