---
name: daichi-animation
description: Load for any work on a game character or how it moves, 2D or 3D. Making a character, its painting or parts, rigging it (skeleton, joints, meshes, dangles), posing and animating it (moves, idles, attacks, timing, polish, moves from video), outfits and looks, sprite-sheet and glTF characters with their clips and clip events, putting a character in the game, and this game's own animation style and move recipes.
---

# Animation

Every character in the game lives in `.daichi/characters/<char>/` and shows in the Animation tab. There are two
kinds:

- **Rigged 2D** (most of this skill): a painting cut into parts, a skeleton that holds them, and moves that pose
  the skeleton. Files: `master.png` (the painting), `parts/`, `body.json`, `scene.json`, `moves/`.
- **Sprite sheet (2D) or glTF (3D)**: frames or a model made elsewhere, with clips and clip events in
  `character.json` (Sprite-sheet and 3D characters, near the end).

`craft.md` beside this skill is about good motion; `rigging.md` is the rig kit's plan format. This game's own
motion style, its move recipes and the user's latest decisions are at the end of this skill.

## The scene comes first

Every rigged character has its scene set up before its skeleton or any move. The scene (`scene.json`) is every
piece back to front with its picture, its joint and where it sits over the master, and it is what the Layers list shows: the
one place the user sees the parts as layers, moves and sizes them, and comments on them. Characters rigged
without one opened to an empty Layers view, so the user couldn't check or fix the art, and it cost rounds of rework.

A piece's `blend` (`"additive"`, `"multiply"` or `"screen"`; leave it out for normal) is how it mixes with what
is under it: additive or screen for glows, fire and magic, multiply for shadows. The user sets it in the Layers
inspector (Blend), and saving copies it onto the body piece the game draws.

The order of `pieces` in `scene.json` is the layer order, back to front, the same as Bring forward / Send
backward in Layers, and Daichi rebuilds the rig from it when the file changes. When one piece shows over
another the wrong way (a head poking through a hat), moving it in the list fixes it with the picture untouched.

Whichever way the parts come, finish with the scene: write `scene.json` with every piece in it (below), or let
`daichi rig build` write it from the rig plan. `daichi anim scene <char>` should list every piece of the body; show
the user the scene, and when they approve it the character's art is done.

## Painting parts

Use `master.png` as the reference. When you fill both roles, generate the parts in this session.
For a separate art agent follow `daichi-art` and name requests `characters/<char>/<what>` so they stay
out of the Assets tab.

What has worked best so far: all the parts (often 8–15) painted together on one sheet, laid out apart on a
transparent background at one shared scale, with the painting attached for the look. Painted together they match
in style and size, and the parts put back together become the character, so nothing has to match a painting pixel
for pixel. Cutting the painting itself (`daichi rig cut`, `rigging.md`) is still there for when it must stay exact.

- Joints that don't show: where a part tucks under its neighbour, its ink line stops and its plain colour carries
  on deep under that neighbour, with no rim, cap or cup; the part in front keeps its outline. The demo rigs' parts
  (`daichi anim demos`) show this well. Say which part goes under which, and
  that the hidden ends stay crisp (image models tend to fade them into a blur).
- Fewer seams: a leg with its foot or a wing with its fingers can be one part that bends over several bones.
- Extra pictures the moves need (closed eyes, a fist) come the same way.

Putting the parts together is yours to do, your own way. Cut the sheet into one PNG per part (the parts stand
apart, so transparency splits them). A piece's place is plain numbers on it in `scene.json`, the same ones the
user changes in Layers:

```json
{ "pieces": [
  { "name": "arm_b", "joint": "shoulder.l", "image": "scene/pieces/arm_b.png", "x": 436, "y": 410, "scale": 0.5,
    "rotate": -12 }
] }
```

`image` is its PNG in the character folder; `x`, `y` are where its centre sits on the canvas, `scale` is canvas
pixels per picture pixel (`scaleY` sizes it up and down on its own, when set), `rotate` is degrees clockwise,
`flip` mirrors it and `shear` leans it (degrees). Daichi writes `parts/` and the body's
pieces from the scene when the file changes. A part goes where it joins its parent, a point on the part onto a
point on the parent, at the sheet's scale; one drawn at another angle than in the painting needs its `rotate`.

To see where they landed: `daichi anim assemble <char>` stacks the pieces over the painting (red is missing, blue is
spill), and `daichi anim lift <char> <piece>` turns a piece on its joint and paints red what is missing behind it.
`daichi anim plan <char>` draws the pieces' `outline`s over the painting. `daichi anim style <char>` measures the
painting's palette and outline; `daichi anim drift <image>` says how far a new picture is from it.
`daichi anim key` removes a flat background. For versioned requests, `daichi art redraw <id> "…"` opens a new version.

**The tools are there to help you, not steps you have to follow.** When one gives a wrong result (a part in the
wrong spot, a bad cut), leave it and get there your own way. Move the piece in `scene.json`,
regenerate just that part or write a small script. The one way that hasn't worked is cropping or repainting a part out
of the painting by hand: it comes out with its neighbours' pixels on it and nothing behind them, and the user
sees it at the first move.

## The skeleton

`body.json` holds the skeleton:

```json
{
  "template": "humanoid", "canvas": [196, 300], "origin": [130, 299],
  "joints": [{ "name": "root", "at": [130, 299] },
             { "name": "hip", "at": [130, 198], "parent": "root", "limit": [-20, 20] }],
  "pieces": [{ "name": "head", "image": "parts/head.png", "joint": "head",
               "looks": { "shut": "parts/head--shut.png" } }]
}
```

- Joints: `name`, `parent`, `at` (the pivot, canvas pixels, y down), optional `limit`.
- Pieces: listed back to front, each on one joint; `looks` are swap pictures. A piece can bend over several joints
  (`daichi anim mesh <char> <piece> --bones a,b,c`). The user edits it in Layers: the layer's Bend section lists its
  `bones`, and the Bend tool moves, adds and removes mesh points and paints weights; a hand-edited mesh is
  `"painted": true` and remeshing keeps it (drop the `mesh` to get a fresh one). `"meshOf": "<piece>"` in place of
  `mesh` shares another piece's mesh (the same arm in another outfit: its points and weights, only the picture
  differs).
- Things that should swing by themselves (hair, cloth, chains) can be `dangles`:
  `{ "name": "hair", "parent": "head", "points": [[x, y]…], "joints": 3, "preset": "hair" }`.
- A held thing can stick to a hand: `daichi anim follow <char> add …`, and moves turn it on and off.
- The user sees and sets a joint's `handles`, `follows` and `dangles` (preset and `settings`) in the rest pose's Rig
  section, and keys a follow's mix or a path's position in a move's Rig section (`follows`, `paths` in the move).
  A handle can bend the other way (`flip`); a live one has `mix` (strength 0–1), `softness` (px), `stretch` and
  `compress`. A joint's `inherit` says what it takes from its parent (a head that stays level:
  `noRotationOrReflection`; a tail that keeps its size: `noScale`). `stance` can size and slant a joint too
  (`scaleX`, `scaleY`, `shearX`, `shearY`).
- `daichi anim lint <char>` tries test poses and reports folds and reach problems.

The rig kit (`daichi rig …`) can help: `build` makes joints, bending meshes and foot handles from a plan
(`rigging.md`), on the scene's pieces as they are; `regions` and `cut` give rough part outlines to plan from.

## Moves

Plans come first. Before keying any move, write one plan per move the character needs: `moves/<name>.plan.md`,
the animator's timing sheet. It is the contract for the move: how you picture it frame by frame before you build
it, and what the user reads and changes; then key the move to it. When the move turns out different, change the
plan with it so the two agree. A professional sheet has the move's purpose in a line; fps, length and
whether it loops; the reference it was timed from and its numbers (`daichi rig inventory <demo> <move>`); then the
key frames in order (anticipation, extreme, impact, overshoot, settle, holds) with what each part does and how
much (degrees, a share of the character's height), how each gap plays (snap, ease, hold), which chains trail and
by how many frames, picture swaps, and beats (signal, fx, sound).

`moves/<name>.move.json`:

```json
{
  "name": "slash", "kind": "action", "fps": 30, "length": 40,
  "poses": [
    { "at": 0 },
    { "at": 6, "spacing": "smooth", "arm_r": { "rotate": -60 }, "chest": { "rotate": -14 } },
    { "at": 9, "spacing": "snap", "arm_r": { "rotate": 70 }, "chest": { "rotate": 20 } },
    { "at": 24, "spacing": "smooth" }
  ],
  "beats": [{ "at": 9, "signal": "hit" }]
}
```

- `kind`: `loop` (end meets start), `action`, `reaction`. An action starts and ends on the rest pose.
- A pose lists only what changes: any joint `rotate`, `x`, `y`, `scale`, `look`. Template bodies also take hand
  and foot goals (`"hand.r": { "to": [x, y], "in": "chest", "pin": true }`). Template feet stay planted by default;
  feet from `daichi rig build` are free until a pose pins them.
- `spacing` is how the gap into a pose plays: `snap`, `smooth`, `hold`, `linear`.
- `curves` add small extra motion on top (a late wrist, a shake): joint → `rotate`/`x`/`y` → `[[frame, change]…]`.
  A key `[frame, change, in, out]` carries its own slopes (change per frame): the user bends them in the
  timeline's Curves view.
  `order: [{ "at": 6, "front": ["arm_r"] }, { "at": 20 }]` brings a part in front for a while. `colors` tint or
  fade a piece (`{"arm_r": [[0, "#ffffff"], [8, "#ff4040"]]}`, `#rrggbbaa` fades). `looks` swap a piece's picture
  from a frame on (`{"eye": [[10, "eye_shut"], [13, "eye"]]}`, `null` hides it). The user keys all three in
  a move by picking a picture in the list (its Layer section; `[` `]` for the order).
  `deforms` bend a meshed piece's picture inside the move: piece → `[[frame, offsets]…]`, offsets one x, y per
  mesh point (canvas px, y down, from where the body puts it), blended to the next key and held past the ends
  (`{"cape": [[0, [0, 0, …]], [8, [12, -3, …]]]}`). The user drags them with a move's Bend tool.
- `beats` fire things at a frame: `signal` (`hit`), `sound` (a sound id the game plays), `fx`, `moment` (a Feel
  moment). `data` is a number or text the game gets with it (`{ "at": 6, "signal": "hit", "data": 12 }`).

Tools: `daichi anim pose` (try a pose), `daichi show move:<char>/<move>` (poses, ghosts, arcs, or the extremes of a
move with few poses; `--frames A-B`, `--sheet`, `--silhouette`, `--xray`), `--graph` (each chain's turn over time,
one chart per chain; `--vs <char>/<move>` charts another below, `--pair 2=5` side by side), `daichi anim lag` (a
chain's follow-through as keys), `daichi anim lint` (sliding feet, pops, seams), `daichi rig film <char> <move>`
(every frame at 1:1 with gif), `daichi rig inventory <demo> <move>` (how much a reference in `~/.daichi/demos/`
moves, and on which frames).

## What earlier characters taught

Notes from agents who rigged a ram, a lizard, a ghost and a gargoyle here; each cost the user rounds of feedback.

- **Copy a reference's cut before its motion.** Open its parts first (one body, one mane, one face, whole legs?).
  Good keys can't save a cut that hides half a leg under the body or spreads a beard over three pieces.
- **Bones for what each part must do.** A body bone in the middle that carries everything, and a legs backbone
  (front and hind pair roots on it) so the body can move all legs as one. A thigh hangs from the body through a
  bone. A leg that bends in three places needs three bones, with its picture weighted along all of them so it
  bends along its length, not at one hinge. A test pose that bends every joint (`daichi anim pose`) shows bad
  weights and folding chains before any move; the weights themselves are in each piece's mesh in `body.json`
  (a bow's knot should ride the head alone; only its tassels swing).
- **Use the generated parts as drawn.** If a part is wrong, regenerate just that part. Repainting by hand
  dirtied every part. Whole closed limbs come back reliably; legs split into segments didn't. Show the
  user the stacked parts before building on them.
- **Read the reference's real keys** (`daichi rig inventory`, `--graph --vs`) instead of guessing timing. Turns copy
  1:1; distances scale by the art's height. A run reads as a run when it copies the reference's foot paths.
- **Legs:** lift feet a frame before a one-frame body snap, or the planted legs stretch and whip. Use one way per
  move (keyed legs, or feet on paths solved every frame), not a switch between them frame by frame. Feet lie flat
  on the ground only; in the air they tilt with the shin.
- **Follow-through:** free ends (tassels, a hood point, a tail tip) move because the body moved, a few frames late;
  parts attached to something ride it. A steady wave on a whole chain reads as a fan blowing. Try `daichi anim lag`
  and dangles before writing your own.
- **Props and draw order:** a prop drawn behind the body can't pass in front of it; plan the arm's path around the
  order, or bring the closed prop in front with `order`.
- **Look the way the user does:** `daichi show` is what the Animation tab plays. Put our strip beside the
  reference's, and keep check frames out of the character folder (they grew one to 180 MB).

## Demo characters

`~/.daichi/demos/` holds thousands of finished rigs from other games to study: how a body like yours is
built, how its moves are timed. `daichi anim demos` says where the card list is: a JSON-lines file, one
character per line with `id`, `game`, `looks` (written by an AI from its picture), `body`, `kind` (`playable`
has game moves, `illustration` is a posed artwork, `pet`), `parts` (from the skeleton), `moves` (plain word →
the real move names; many games call attacks `skill`, and many only `run`, never `walk`) and `picture`.
Search it with your own text search; `daichi anim demos <id>…` shows your picks on one picture sheet, and
`--add` copies them into the project to open and study (they never go in the game).

## Rig controls

Each control in `craft.md`'s Rig controls has its command (`add` / `remove`, each with `--help`):

- `daichi anim handle <char> add …`: a handle moves can pose (a gun to aim, a tail tip); `--live` lets the game aim it.
- `daichi anim follow <char> add|suggest …`: joints that copy another (pupils, wheels, a held prop).
- `daichi anim shape <char> add …`: shape keys on a meshed piece (a cheek puff, a blink squash).
- `daichi anim path …`: lines joints are laid along (a tread, a snake). `daichi anim point …`: named spots the game
  reads (muzzle, fx). `daichi anim hitbox …`: hit shapes traced from pieces. `daichi anim mask …`: a piece shown
  only inside a shape. The user makes and edits these in Build too. The game finds hit boxes and points by their
  `name` (the rig sprite's `hitsAt(x, y)` and `point(name)`); a move's `deforms` can key a hit box's corners like
  a mesh's.
- `daichi anim dangles <char>` finds long thin pieces that should dangle; `daichi anim mix <char> <from> <to> <s>`
  sets how long one move blends into the next.
- `daichi anim body` and `daichi anim moves` print what the character has; `daichi anim library` lists ready moves
  that fit its template; `daichi anim skills` writes one move per row of a skill table.
- `daichi anim measure <char> <move> --vs ref:<demo>/<move>` and `daichi anim target --vs <demo>` put our numbers
  beside a reference's, read from its own keys;
  `daichi anim profile` shows or picks the genre's timing targets the lint reads.

## From video

`daichi anim take <char> <move> <video>` imports a recording, `daichi anim keypoints` tracks it, and
`daichi anim track` blocks key poses from the track.

## More

- **More paintings**. When a move needs a view the painting doesn't have (side view, crouch), generate one
  in the same style and run `daichi anim master <char> add <name> <file> --note "…"`.
- **New look on an existing rig**. Use the new painting and the rig's parts
  (`parts/<piece>.png`, each already in its place on the full canvas) as references. Generate each part
  as the new character, same size and place, same file names. Put what comes back in `parts/`; Daichi keeps the
  Layers view in step. No guide pictures or scripts needed. Where the new look's shape differs a lot (a cape that is
  now cables), tell the user that spot keeps the rig's outline, or give that part its own redraw or new joints.
- **Looks and outfits:** `daichi anim looks <char> hands|faces` and `daichi anim parts <char> --outfit <name>` make a
  layout guide. `daichi anim cut` and `daichi anim outfit` bring the result back.
- **Build:** the user moves and comments on parts there; `daichi anim scene <char>` lists open comments, then `daichi anim comment <char> <id> --done "what changed"`.
  The user also makes, renames, copies, splits, deletes and re-hangs joints there. A rename or delete changes the
  name everywhere it appears (body, scene, every move), so a joint you knew by one name may have another now:
  read `body.json` again before keying. You do the same with `daichi anim joint <char> rename <from> <to>` and
  `daichi anim joint <char> delete <name>` (like Spine: the joints below it and the pieces, hit boxes, masks and points on them go too; moves drop their keys).
- **New character:** `daichi anim new <id>` starts one from a template; the painting comes first (the `daichi-art` skill's Characters part: request
  `characters/<char>/master`, `daichi art use … --to .daichi/characters/<char> --key`).

## Using in the game

The character's sources stay in `.daichi/characters/<id>/`; "Use in game" (or `daichi anim bake <char>`) writes the one
file the game plays, `<id>.rig.json`, in `src/characters/` the first time. The game may move it to any folder: Daichi finds
it by name and bakes it again a moment after any change to the sources (a move, or the user erasing or painting a part in
Scene), so what the user edits shows up in the game. That file is Daichi's output: anything changed in it directly, by
hand or by a script, is lost at the next save, and the user's own edits would seem to never reach the game. So change the
sources, never the baked file. To ship the pictures smaller (load size, or a page too big to fit), set `atlasScale` in
the character's `character.json` (e.g. `0.5` of painted size) and bake; every later save keeps it.

<!-- engine -->
<!-- loader -->
The player comes with the content loader (`daichi content add characters`, when there is one for this engine;
`daichi content update` for an older copy). `import { characters } from "<loader>/characters"`, `await characters.load(["<id>"])`, and the
loader's `characters.ts` says how one is put in this engine's world. It has `play(name, { loop, mix })`, `queue(name)` and
`wear(outfits)`.
<!-- end -->
<!-- no loader -->
Daichi has no player of these characters for this game's engine: unless the `daichi-engine` skill says otherwise, nothing in
the game draws a `<id>.rig.json`. Tell the user so before making a character for this game.
<!-- end -->
<!-- end -->

<!-- loader -->
A character placed in a content file (`{ "type": "sprite", "character": "<id>", "clip": "idle" }`, a `mesh` node in 3D)
loads and plays by itself; `characters.of(<what the code got>)` is that character.
<!-- end -->

`daichi check` reports two characters with the same name and a character the game can't play.

**An engine without a character player** gets pictures instead: "Use in game" (or `daichi anim export <char>`) draws
every move, in every outfit, into one sheet `<id>.png` and `<id>.sheet.json` beside it (each picture's place from the
feet, speed, loop, beats), and into the engine's own animation file when Daichi knows how. They are made again after
every change, the way they were made last. `--fps` (24) and `--scale` say how many and how large; `--moves a,b` and
`--outfits a,b` (or `none`) keep it small, `all` takes them all again; `--to <folder>` moves it.

## Verify a large rig

Compare each move or outfit by name with a boolean check such as
`isDeepStrictEqual(actual, expected)` from `node:util`. A failing deep assertion can spend more memory
formatting a diff than the entire bake. Count all differences, including removed and added names.
Report at most five names and their sizes. Keep the full rig, mesh arrays and atlas out of error messages.
For example, when the set of outfits should stay unchanged, run this inside a verification script.

```js
import { isDeepStrictEqual } from "node:util";
const byName = rig => new Map(rig.outfits.map(outfit => [outfit.name, outfit]));
const prev = byName(before), next = byName(after);
let failures = 0;
for (const name of new Set([...prev.keys(), ...next.keys()])) {
  const a = prev.get(name), b = next.get(name);
  if (isDeepStrictEqual(a, b)) continue;
  if (++failures <= 5) {
    const size = v => v ? Object.keys(v.looks).length : "missing";
    console.error("outfit", name, "looks", size(a), "->", size(b));
  }
}
if (failures) throw new Error(failures + " outfits changed");
```

## Sprite-sheet and 3D characters

`.daichi/characters/<id>/character.json` describes one: `id`, `dim` (`2d` sprite sheet, `3d` glTF, or `rig`), the
source file, `clips`, and notes. The sheet or model stays among the game's files; `source` is its path in the
folder the game is served from (`assets/hero.png`). (A rigged character can have one too; it only registers it.)

- **Clips:** each has `name`, `loop`, `speed` and `events`. Usual names are `idle`, `walk`, `run`, `attack`,
  `hit`, `die`, `celebrate`; code plays clips by name. A 2D clip is a range of the sheet's `frames`; a 3D clip
  comes from the model file, so a new one is exported there.
- **Events** fire Feel moments: `{ "frame": 12, "moment": "wren.step" }` for 2D, `{ "time": 0.4, "moment": "hit" }`
  for 3D. The moment plays its feel and sound, so footsteps and impacts stay data. A new moment needs a feel file
  and an audio event.
- **Using:** "Use in game" registers the character so actors reference it: a `sprite` (2D) or `mesh` (3D) node
  with `"character": "wren", "clip": "idle"`. Code switches clips through the node it grabbed by `bind`.
- **3D fixes:** scale and forward axis are set in `character.json` (`scale`, `forward`), so the model file stays
  as exported.

## For a task

Checklist items tagged `[animation]`: `daichi task requests animation`, `daichi task show <task> [<n>]` for context,
`daichi task tick <task> <n> --evidence "character:<id> art:<id> …"` when done; the user approves.
