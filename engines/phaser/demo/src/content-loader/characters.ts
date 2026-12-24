// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * This game's rigged characters: each `<id>.rig.json` is made by Daichi from the character's
 * sources (edit it in Daichi's Animation tab; Daichi keeps this file up to date). The file name is
 * the id, and the file can live in any folder of the game's source.
 *
 * ```ts
 * import { characters } from "./content-loader/characters";
 * await characters.load(["wren"]);                     // before the scene shows him
 * const wren = characters.add(this, "wren", 200, 300); // feet at 200, 300; plays "idle"
 * wren.play("walk");
 * wren.queue("idle");
 * ```
 *
 * An actor or a scene file can place one too: a `sprite` node with a `character`;
 * `characters.of(actor)` is it.
 *
 * Beats in a move fire on the scene: `"daichi:signal"` for gameplay (`{ signal, character, move }`)
 * and `"daichi:beat"` for every beat. Needs only Phaser.
 */
import { GameCharacters } from "./phaser/gameCharacters";

export { GameCharacters } from "./phaser/gameCharacters";
export type { RigSprite } from "./phaser/rig";
export { RIG_BEAT, RIG_SIGNAL } from "./phaser/rig";

export const characters = new GameCharacters(
  import.meta.glob(
    [
      "/**/*.rig.json",
      "!**/node_modules/**",
      "!**/dist/**",
      "!**/public/**",
      "!**/docs/**",
      "!**/.daichi/**",
    ],
    {
      import: "default",
    },
  ),
);
