---
name: daichi-content
description: Load before making or changing anything the user will want to open and adjust by hand: a place, a screen, popup or HUD piece, a character or object that is placed or reused, the game's colours and styles, an effect with a look. Says what content files are and how the game's code uses them.
---

# Content

<!-- no loader -->
Daichi has no content loader for this game's engine, so it has none of Daichi's scene, screen, actor or effect files, and
`daichi content add` says so. Make those things the engine's own way (the `daichi-engine` skill). What the user can
still open and change by hand:

- **The engine's own scene files**, when it has them: each is in Play › Scenes, alone.
- **Numbers**: a tuning file, `<id>.tuning.json`, with words for each (the `daichi-config` skill).
- **Any moment of the game**: a Scenario that jumps there, and Actions that change it while it runs (`daichi-test`).
- **A literal in code**, often, in JavaScript and TypeScript: a number or a text written in the line that makes a thing.
- **Prices, products and sounds**: data files with a tab of their own (`daichi-economy`, `daichi-monetization`,
  `daichi-audio`).

So a number that shapes the game (a speed, how many, how far apart) goes in a tuning file, and the code reads it. The place,
the colour and the words of one thing can stay plain values in the line that makes it, where this engine's guide
(`daichi-engine`) says the user can change them there by hand.
<!-- end -->
<!-- loader -->
The user opens a scene, a screen, an actor or an effect in Daichi on its own, in an instant, and moves, resizes,
recolours and retypes it by hand. That works when the thing is a **content file**: a small JSON file in the game's
own source that the game reads through its content loader. Daichi draws the file itself with the same loader,
without running the game, and edits the same file the game ships, so what the user sees is what players get, and
their edits cost no tokens.

Content files pay off for what the user will want to touch: places, screens and popups, characters and objects that
are placed or reused, the kit, effects with a look. Logic stays in code. Something drawn in plain code still works; it
just can't be opened alone. The same goes for a look code adds to a file once it's built: Daichi only sees the file.

## Files

Anywhere in the game's source (not `public/`). The file name is the id.

| File | What it is |
|---|---|
| `<id>.scene.json` | a place: what is placed where, on which layer. Only where this engine's loader builds one (below) |
| `<id>.screen.json` | a screen, popup or HUD piece |
| `<id>.actor.json` | a character or object, or a piece screens reuse (a button) |
| `<id>.feel.json` | an effect: shake, flash, squash, particles, a floating number |
| `<id>.tuning.json` | numbers the game is tuned by (speeds, health, timers), with words for each |
| `<id>.rig.json` | a rigged 2D character, made by Daichi (the `daichi-animation` skill) |
| `kit/` | one per game: `colors.json`, `texts.json` (text styles), `fonts.json`, `sizes.json` (design size, spacing, radii, touch size), `slices/<folder>/<id>.slice.json` |

`daichi content list` shows the ones the game has and where code uses them.

## The loader

`daichi content add` copies the loader into the game once (`src/content-loader/`; move it if you like). From then
on it is the game's own code: it imports nothing from Daichi and needs only the game's engine, so the game builds
the same without `.daichi/`. `daichi content update` brings a newer copy and keeps
files the game changed.

More parts come one by one, when the game needs them, each a file beside the loader and the user's own tab:
`daichi content add economy` (prices, rewards, curves: `daichi-economy`), `catalog` (products and ads:
`daichi-monetization`), `sound` (sound events and buses: `daichi-audio`), `retention` (how far players get:
`daichi-retention`) and `characters` (rigged 2D characters: `daichi-animation`).

<!-- end -->
<!-- engine -->
<!-- loader -->
In code, each file is asked for by its id. What a call gives back is a real object of the engine, and what else it takes
(the scene it goes in, a place) is as this engine does it: the loader's `index.ts` starts with a short example.

```ts
import { content } from "./content-loader";

const shop = content.screen("shop", { coins: 120 }); // over the world
shop.on("buy", () => buy());                         // a node with "bind": "buy" was tapped
shop.set({ coins: 90 });                             // new data, updated in place
shop.close();

const hero = content.actor("hero");
content.feel("crit", hero, { amount: 25 });          // plays on the object (or a point)
const player = content.config("player");             // player.tuning.json's values, kept current
```

A **scene file** is a node tree like an actor's, with the layers it draws in order and the camera's view; it places
actors. The `daichi-play` skill has it.
<!-- end -->
<!-- end -->
<!-- loader -->

An id the game doesn't have throws, naming the closest one.

## What goes in a file

A screen and an actor are a tree of nodes under `root`; each node has a `type` or places an `actor`. A screen's nodes
are placed with `rect` (anchors, so it fits every phone); an actor's world parts with `transform`. Values starting
with `@` are filled from the data code passes. Colours, text styles and slices are names from the kit.

```json
{
  "see": "shop-open",
  "states": { "default": { "coins": 120 }, "broke": { "coins": 0 } },
  "root": {
    "name": "Shop", "type": "group",
    "children": [
      { "name": "Dim", "type": "shape", "fill": "#000000aa", "rect": { "anchor": "stretch" } },
      { "name": "Panel", "type": "shape", "shape": "rounded", "fill": "ink",
        "rect": { "anchor": "center", "size": [560, 640] },
        "children": [
          { "name": "Coins", "type": "text", "style": "number", "text": "@coins",
            "rect": { "anchor": "top", "offset": [0, 40], "size": [300, 60] } },
          { "name": "Buy", "actor": "button", "bind": "buy", "props": { "label": "Buy" },
            "rect": { "anchor": "bottom", "offset": [0, -40] } }
        ] }
    ]
  }
}
```

| `type` | What it takes |
|---|---|
| `group`, `slot` | nothing: a holder for its children, a place that code fills |
| `text` | `text`, `style` (a text style of the kit), `align` (`left`, `center`, `right`), `fit` and `overflow` (`daichi-ui`) |
| `shape` | `shape` (`rect`, `rounded`, `circle`), `fill`, `stroke`, `strokeWidth`, `radius` (a number or a name of the kit) |
| `sprite` | `image`, `tint`; `"fit"` in its `rect`: `contain`, `cover`, `stretch` or `none` |
| `slice` | `slice` (`daichi-ui`) |
| `stack` | children in a row, a column or a grid (`daichi-ui`; screens only) |
| `particles` | `preset`: `embers`, `sparks`, `snow` or `confetti` |

- Any node can have `alpha`, and `visible`: `"visible": "@canBuy"` shows it while that value is true, `"!@canBuy"`
  hides it then.
- `states` is sample data to look at the screen with (empty, full, longest text): Daichi's state picker shows each.
- `"actor": "button"` places `button.actor.json`; its `props` fill that actor's `@` values. The actor declares them, with
  a `type` (`string`, `number`, `boolean`, `image`, `color`, `list`, `object`) and a `default` (`daichi-ui` has a whole button).
- An image is a path in the folder the game is served from (`public/assets/ui/gem.png` is
  `"image": "assets/ui/gem.png"`), loaded when first needed.
- `"character": "hero"` on a `sprite` node (`mesh` in 3D) places a rigged character. It loads and plays by itself (`clip`
  says which move) once the code imports the `characters` part; `characters.of(<what the code got>)` is it, to play moves.

```json
{ "root": { "name": "Hero", "type": "group", "children": [
  { "name": "Body", "type": "sprite", "image": "assets/hero/body.png" },
  { "name": "Hat", "type": "sprite", "image": "assets/hero/hat.png", "transform": { "pos": [0, -48] } }
] } }
```

```json
{ "see": "boss", "layers": [
  { "t": 0, "type": "shake", "amount": 8, "duration": 180 },
  { "t": 0, "type": "squash", "amount": 0.2, "duration": 160 },
  { "t": 40, "type": "number", "value": "@amount", "duration": 700 }
] }
```

The kit is a folder, one file per kind; the folders under `slices/` only arrange them for the user (`dialogue/`,
`buttons/`, `frames/`), ids stay unique. A font with a file loads it wherever the game is drawn.

```json
// kit/colors.json
{ "ink": "#1b1d24", "cream": "#fff3dc" }
// kit/texts.json
{ "title": { "font": "display", "size": 44, "min": 32, "color": "cream" } }
// kit/fonts.json
{ "display": { "family": "Cinzel", "file": "public/fonts/cinzel.woff2" } }
// kit/sizes.json
{ "design": { "width": 720, "height": 1280, "match": 0.5 }, "space": [0, 8, 16, 24], "touch": { "min": 88 } }
// kit/slices/panels/panel.slice.json
{ "image": "assets/ui/panel.png", "insets": [24, 24, 24, 24] }
```

`sizes.json` also holds `radius`, corner sizes by name (`"radius": { "m": 16 }`; `rounded` takes `m` by itself). A
text style can also have `weight`, `stroke`, `strokeColor`, `letterSpacing` and `lineHeight`. A font's `family` is one
name, not a list.

The kit can also be one file, `theme.json`; `daichi content split-kit` makes a kit folder of it.

A sound is a layer of an effect (`{ "type": "sound", "sound": "coin" }`: a sound the game loaded, or an event of the
`sound` part), or a line of code beside the call.

## See it in the game

Opened alone, a file shows by itself on Daichi's stage. To see it where it really appears (a popup three levels in, a
hit effect in a fight), name a Scenario in `see`: the id of a Scenario that puts the real game in that moment
(the `daichi-test` skill, Scenarios). The user then gets one button that plays the game up to there with their
edits in it. Without `see`, Daichi offers the Scenarios whose code reaches the code that uses the file. Something
on screen from the first frame doesn't need one.

Inside a Scenario the user can also select and adjust what the loader built, and the change is saved to the same
file.

## What Daichi checks

Only that each content file parses and matches its format, and that what it names is there (a `see` whose Scenario you
haven't written yet shows as missing until you do). Whether something is a content file or plain code is never
checked.
<!-- end -->
