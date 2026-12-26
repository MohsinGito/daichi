- **A PixiJS game has no files for scenes, actors, screens or moments**: they are classes in code, seen through a Scenario.
- The user can move and change a thing by hand when its values are plain numbers on the line that makes it, such as
  `new Sprite({ label: "Sign", texture, x: 120, y: 300 })`. Give things a `label`: that is the name the user sees.
- A number the user should try is in a tuning file, imported: `import { values as hero } from "./tuning/hero.tuning.json"`.
