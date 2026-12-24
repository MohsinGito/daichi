/**
 * `@daichi/runtime/phaser`: Daichi content in Phaser games (doc 04).
 *
 * ```ts
 * import { daichi } from "@daichi/runtime/phaser";
 * import content from "virtual:daichi";
 * new Phaser.Game({ ...config, plugins: { global: [daichi.plugin(content)] } });
 * // in a scene
 * const shop = this.daichi.ui.open("shop", { title: "Shop" });
 * shop.on("buy", () => purchase());
 * this.daichi.moment("chest.open", { at: chest });
 * ```
 */
import type Phaser from "phaser";
import type { Content } from "../core/content";
import type { RuntimeOptions } from "../core/runtime";
import { useCharacters } from "./characters";
import { DaichiGame, GLOBAL_KEY } from "./plugin";

export type { TextureRef } from "./assets";
export { loadSheets } from "./assets";
export type {} from "./augment";
export type { BehaviorInfo, SettingDef, SettingDefs } from "./behavior";
export { Behavior, behaviorsOf } from "./behavior";
export type { At, MomentCtx } from "./feel";
export { FeelPlayer } from "./feel";
export { GameCharacters } from "./gameCharacters";
export { DaichiGame, DaichiScene, StageScene } from "./plugin";
export { RIG_BEAT, RIG_SIGNAL, RigSprite, rigOf } from "./rig";
export { LayoutHandle, UiLayer } from "./ui";
export { buildActor, buildNode, findNode, loadScene, SceneHandle } from "./world";

export const daichi = {
  /** The global plugin entry for `plugins: { global: [...] }` in the game config. */
  plugin(content: Content, options: RuntimeOptions = {}): Phaser.Types.Core.PluginObjectItem {
    useCharacters();
    return { key: GLOBAL_KEY, plugin: DaichiGame, start: true, data: { content, options } };
  },
};
