/**
 * This game's rigged 2D characters: each `<id>.rig.json` is made by Daichi from the character's
 * sources (edit it in Daichi's Animation tab; Daichi keeps this file up to date). The file name is
 * the id, and the file can live in any folder of the game's source.
 *
 * ```ts
 * import { characters } from "./content-loader/characters";
 * await characters.load(["wren"]);       // before the scene shows him
 * const wren = characters.make("wren");  // an Object3D, feet at its origin; plays "idle"
 * scene.add(wren);
 * wren.play("walk");
 * wren.update(dt);                       // each frame, like an animation mixer
 * ```
 *
 * An actor can place one too: a `mesh` node with a `character`; `characters.of(actor)` is it.
 *
 * Beats in a move fire on the character: `"daichi:signal"` for gameplay (`{ signal, character,
 * move }`) and `"daichi:beat"` for every beat. Needs only Three.js.
 */
import { GameCharacters } from "./three/gameCharacters";

export type { RigObject } from "./three/rig";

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
    { import: "default" },
  ),
);
