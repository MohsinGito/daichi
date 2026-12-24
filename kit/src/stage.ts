/**
 * Daichi's own stage page draws one scene, actor or screen from the game's files, without the game.
 * An engine that can do that has a `stage.ts` in its folder, which exports `draw`.
 */
import type { Content } from "@daichi/runtime/content/content";

export interface Stage {
  content: Content;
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
