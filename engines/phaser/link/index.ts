/**
 * Joins a Phaser game to Daichi: put in the page before the game's own code, never part of its
 * build. As each game of the page boots it gets Daichi's plugin, which knows its scenes; from then
 * on `hooks.ts` says where everything is.
 *
 * The game's content files (`<id>.screen.json`, `<id>.actor.json`…) are drawn by its own loader;
 * the screens that loader opens count as open here, so they select and edit inside a Scenario too.
 * A page that shows one file alone draws it on Daichi's stage, and the game's own games don't start.
 */
import { drawAlone, join } from "@daichi/kit";
import { BUILT_EVENT, type Built } from "@daichi/runtime/content/dev";
import Phaser from "phaser";
import type { LayoutHandle } from "../loader/ui";
import { draw } from "../stage";
import { installHappened } from "./happened";
import { adoptScreen, DaichiGame, GLOBAL_KEY } from "./plugin";
import { type SceneModule, setSceneFiles } from "./sceneFiles";

const daichi = join({ id: "phaser", version: Phaser.VERSION });
installHappened();

// Scene files are the game's own code: Scene view opens each on its own.
setSceneFiles(
  import.meta.glob<SceneModule>([
    "/**/*.scene.{ts,tsx,js,mjs}",
    "!**/node_modules/**",
    "!**/.daichi/**",
    "!**/dist/**",
  ]),
);

// `boot` is protected in Phaser's types; the game calls it once the page is ready.
const proto = Phaser.Game.prototype as unknown as { boot: (this: Phaser.Game) => void };
const { boot } = proto;
proto.boot = function (this: Phaser.Game) {
  const isStage = this.config.installGlobalPlugins.some(
    (p: { key: string }) => p.key === GLOBAL_KEY,
  );
  if (daichi.page.alone && !isStage) return;
  if (!isStage) this.plugins.install(GLOBAL_KEY, DaichiGame as never, true, undefined, { daichi });
  boot.call(this);
};

addEventListener(BUILT_EVENT, (e) => {
  const { kind, object } = (e as CustomEvent<Built>).detail;
  if (kind === "layout") adoptScreen(object as LayoutHandle);
});

if (daichi.page.alone) drawAlone(daichi, draw);
