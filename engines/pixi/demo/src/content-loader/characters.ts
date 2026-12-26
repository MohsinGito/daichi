// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * This game's rigged 2D characters: each `<id>.rig.json` is made by Daichi from the character's
 * sources (edit it in Daichi's Animation tab; Daichi keeps this file up to date). The file name is
 * the id, and the file can live in any folder of the game's source.
 *
 * ```ts
 * import { characters } from "./content-loader/characters";
 * await characters.load(["wren"]);                               // before the scene shows him
 * const wren = characters.make("wren", { x: 200, y: 300, scale: 0.5 }); // feet at x, y; plays "idle"
 * world.addChild(wren);
 * wren.play("walk");
 * wren.queue("idle");
 * ```
 *
 * Beats in a move fire on the character: `wren.on("daichi:signal", …)` for gameplay (`{ signal,
 * character, move }`) and `"daichi:beat"` for every beat. Needs only PixiJS 8.
 */
import { rigFiles } from "./rig/gameFiles";
import { GameCharacters } from "./pixi/rig";

export { RIG_BEAT, RIG_SIGNAL } from "./rig/character";
export { GameCharacters, type RigSprite } from "./pixi/rig";

export const characters = new GameCharacters(rigFiles);
