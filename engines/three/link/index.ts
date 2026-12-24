/**
 * Joins a Three.js game to Daichi: put in the page before the game's own code, never part of its
 * build. The first frame the game draws tells which renderer, scene and camera are the game's
 * (`drawing.ts`); from then on `hooks.ts` says where everything is.
 *
 * The game's content files are drawn by its own loader, and the screens that loader opens are known
 * here. A page that shows one file alone draws it on Daichi's stage, over the game.
 */
import { drawAlone, join } from "@daichi/kit";
import { BUILT_EVENT, type Built } from "@daichi/runtime/content/dev";
import type { DomLayout } from "@daichi/runtime/dom/ui";
import { REVISION } from "three";
import { followDrawing } from "./drawing";
import { noteSounds } from "./happened";
import { hooks } from "./hooks";
import { draw } from "./stage";

const daichi = join({ id: "three", version: REVISION });

if (daichi.page.alone) drawAlone(daichi, draw);
else {
  noteSounds();
  const screens = new Set<DomLayout>();
  addEventListener(BUILT_EVENT, (e) => {
    const { kind, object } = (e as CustomEvent<Built>).detail;
    if (kind === "layout") screens.add(object as DomLayout);
  });
  /** The ones in the page, the front one last. */
  const open = () => {
    for (const screen of screens) if (!screen.el.isConnected) screens.delete(screen);
    const behind = (a: DomLayout, b: DomLayout) =>
      a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING;
    return [...screens].sort((a, b) => (behind(a, b) ? -1 : 1));
  };
  followDrawing((now) => daichi.ready(hooks(daichi.page, now, open)));
}
