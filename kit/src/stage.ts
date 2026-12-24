/**
 * A page that shows one scene, actor or screen of the game by itself, on Daichi's own stage. An
 * engine draws it with a function like this. One that needs nothing of the game's own code for it
 * exports it as `draw`, with the engine's `version`, from a `stage.ts` in its folder: then Daichi
 * opens the file in a page of its own, without starting the game.
 */
import type { Daichi } from "./hooks";

export interface Stage {
  /** `page` says what to show and has the game's files; `ready` takes the stage's hooks. */
  daichi: Daichi;
  /** The game's rigged characters, by file, each loaded when something places it. */
  rigs: Record<string, () => Promise<unknown>>;
  parent: HTMLElement;
  /** In the screen's own pixels: `parent` × `pixelRatio`. */
  width: number;
  height: number;
  pixelRatio: number;
}

/** Draws what the page's address asks for; what it returns is called with each new size. */
export type DrawStage = (stage: Stage) => (width: number, height: number) => void;

/** Says that everything on the stage is built, for Daichi's pictures. */
export function stageBuilt(): void {
  (globalThis as { __daichiStage?: string }).__daichiStage = "built";
}

/** Draws in `parent`, at its size, also when that changes. */
export function drawIn(
  parent: HTMLElement,
  draw: DrawStage,
  { daichi, rigs }: Pick<Stage, "daichi" | "rigs">,
): void {
  const pixelRatio = Math.min(devicePixelRatio || 1, 2);
  const size = () =>
    [
      Math.max(1, Math.round(parent.clientWidth * pixelRatio)),
      Math.max(1, Math.round(parent.clientHeight * pixelRatio)),
    ] as const;
  const [width, height] = size();
  const resize = draw({ daichi, rigs, parent, width, height, pixelRatio });
  new ResizeObserver(() => resize(...size())).observe(parent);
}
