# The engines

One folder for each game engine. Everything Daichi knows about an engine is in its folder; `kit/` and `runtime/` name none.

## What a folder holds

| Part | What it is |
|---|---|
| `engine.json` | its name, and the npm packages that say a game uses it |
| `link/` | joins a running game to Daichi: what is on screen and where, picking, pause, pictures. `index.ts` is loaded first in the game's page |
| `editor/` | Scene view: handles, dragging, and what a drag writes |
| `stage.ts` | draws one scene, screen or actor in Daichi's own page, without the game |
| `loader/` | becomes the game's own code with `daichi content add`: `index.ts` opens the content files, `characters.ts` plays Daichi's 2D characters |
| `demo/` | a small finished game, to try things on |
| `test/` | the games `npm run test:engines` plays, and what they answered |
| `package.json` | the engine itself as a package, for types and unit tests (`*.test.ts` beside the code) |

A part an engine doesn't have is simply not there: Three.js has no `stage.ts` yet. Which other files a folder has is up to the engine.

## Which way imports go

| | may use | never |
|---|---|---|
| `runtime/src` | itself | `runtime/tools`, the kit, an engine |
| `runtime/tools` | `runtime/src` | the kit, an engine |
| `kit` | `runtime/src` | an engine |
| `engines/<id>/loader` | `runtime/src` | the kit, the rest of its folder: it is copied into games, and ships |
| `engines/<id>/link`, `editor`, `stage.ts` | its `loader`, the kit, `runtime/src` | another engine |

Between these folders write the package's name (`@daichi/runtime/content/layout`), inside one a relative path.

## Add one

1. `engines/<id>/engine.json`: `{ "id": "<id>", "label": "<Name>", "packages": ["<npm package>"] }`. `id` is the folder's name.
2. `package.json` and `tsconfig.json` as in `three/`, then `npm install`.
3. `link/index.ts`. Start from the engine that is most like it. Then `loader/`, `editor/` and `stage.ts`, as far as the engine can.
4. A game in `demo/` or `test/`, and `test/<name>.game.ts` that says what to try in it. `npm run test:engines -- <id> --write` keeps its answers.
5. `touch crates/project/build.rs`, so Cargo sees the new folder.

One list of engines is left: `Engine` in `crates/project/src/config.rs`. It goes in phase 4 of [the plan](../docs/plans/engines/refactor.md), and what
the crates, the app and the texts still say about Phaser and Three.js goes in phases 4, 6 and 9.
