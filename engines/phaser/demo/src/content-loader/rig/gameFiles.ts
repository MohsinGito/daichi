// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * The game's characters: every `<id>.rig.json` in its source, wherever it is. Vite finds them, and
 * each loads when it is asked for. A game that isn't built with Vite makes its own `GameCharacters`,
 * with a list like this one: the file's name, and a function that imports it.
 */
export const rigFiles = import.meta.glob(
  [
    "/**/*.rig.json",
    "!**/node_modules/**",
    "!**/dist/**",
    "!**/public/**",
    "!**/docs/**",
    "!**/.daichi/**",
  ],
  { import: "default" },
);
