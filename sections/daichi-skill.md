---
name: daichi
description: Load first in any game Daichi edits. What Daichi is, where each thing is in its app (to guide the user), and how the parts you build show up there: Scenarios, Configs, Moments, Scenes, Actors, Screens.
---

# Daichi

Daichi is the editor the user makes this game in. Its best trick: **jump anywhere in the game and see what's
happening**, then tune it by hand without asking you. That only works for the parts you make the Daichi way, so
what you build should show up there.

## The idea in one line

Everything you build gets a **Scenario** so the user can jump to it, and inside it the user finds the few
**Configs** worth changing and the **Moments** that make it feel good.

| In the app | What it is | Where you make it |
|---|---|---|
| **Scenario** | the real game started at one situation ("boss fight, full health"), fully playable from there; chapters jump to each beat of a longer one | `.daichi/scenarios/<group>/<id>.scenario.ts` (`daichi-test`) |
| **Config** | a number the user tunes while playing (a speed, a wave size) | a tuning/config file, one per system (`daichi-config`) |
| **Moment** | the punch of a beat: shake, flash, squash, particles, a sound | a feel file (`daichi-feel`) |
| **VFX** | effects (a slash, a hit spark) alone in empty space, again and again, to look at and tune | a Scenario in `.daichi/scenarios/vfx/`, a chapter per effect (`daichi-test`) |
| **Scene** | a place: what is placed where (a level, a hall, a map) | a scene file; it places actors (`daichi-play`) |
| **Actor** | a character or object placed or reused (an enemy, a chest) | an actor file (`daichi-play`) |
| **Screen** | a screen, popup or HUD piece | a screen file (`daichi-ui`) |
| **Action** | a button that changes the running game ("give 1000 coins") | `.daichi/actions/<group>/<id>.action.ts` (`daichi-test`) |

<!-- no loader -->
Daichi has no content loader for this game's engine, so scenes, actors, screens and moments are made the engine's own way
(`daichi-engine`), not in Daichi's files; the user sees them in the running game. Scene files the engine has itself are in
Play › Scenes too, where the user opens each one alone and changes it by hand.

<!-- end -->
`daichi-content` has the file formats; each tab's skill (`daichi-<tab>`) has the details. This game's own look
and feel are its directions: the user's decisions, the recipes for its moments and things, and the latest
changes. Animation, UI, Feel and Sound are at the end of their tab's skill (`daichi-animation`, `daichi-ui`…); the
others (Look, VFX, Writing…) are their own skills, `direction-<card>`. Load the one for what you work on, from a task or
a chat; when the user decides something new, write it into the recipe or card so the next agent has it. `daichi --help` lists
the commands; `daichi scenario list`, `daichi config list` and `daichi action list` show what exists now.

**The engine.** Is there a skill `daichi-engine`? Read it before you change the game: how things are done with this game's engine, and it counts where
another skill shows them another way. `daichi engine` says which one this game has, what works with it, and the others it can have: Daichi's, and
those of the user's other games. `daichi engine use <name or folder>` gives it another, `daichi engine back` the one before; `.daichi/game/` stays.
Does Daichi not know it, `daichi-bring-engine` says how to join it, from inside this game (`.daichi/engine/`, and `.daichi/game/` for what is only
about this one). The user has the same without a command. A folder that doesn't show its engine is asked for it when Daichi is set up there ("Not sure
yet" is fine: pick it with them when you start building). Play says when Daichi doesn't know the engine, with **Teach it**: an agent does that, and
Play says when the first moment can be played. Some engines Daichi knows and can't run the games of yet: Play, Build, Testing and Retention say so, the user
plays in the engine itself, and `daichi-engine` says what there is here for such a game. Settings › Project › **Engine**: what works, **Add more**, **Change** and **Go back**.

## The game Daichi runs

Play runs every program in `.daichi/project.json` `run` together: the game's dev server and anything else it
needs (a local backend, an auth server), each `{ "cmd": "…", "port": 8791 }` with its own name. The game's own page is `client`;
on Vite that is `{ "vite": ".", "port": 5173 }` with the folder it is in, because Daichi starts Vite itself to look into the game: a `cmd` that
starts Vite shows the game and nothing in it. Put every
program the game needs there, so Daichi starts, stops and restarts them as one; a program the game starts on
its own is out of Daichi's sight and goes stale. Daichi sets `PORT` for each one.

- `daichi run list`: each program, running or not, its port and when it started.
- `daichi run logs <name>`: its last output. `daichi run restart <name>`: start it again after changing its code
  or config (a stray copy holding its port is stopped first).
- `daichi action run <id> [--input key=value]`: press an action's button in the game Play shows and see what it
  said back, as the user would.
- `daichi link open [--scenario <id>]`: your own hidden copy of the running game, as the app opens it. Then `daichi link shot` for a
  picture, `click`, `move`, `drag`, `key`, `send` (pause, an action…), `things`, `set`, `eval`; `daichi link` says what the game tells Daichi. The
  user's game isn't touched. Another way of your own is fine too: `daichi run list` has the game's port.
- `daichi show <what>`: pictures of `move:<char>/<move>`, `board:<board>/<item>`, `clip:<file>`,
  `device:<id>` (a real phone), and `scene:<id>` alone where the engine keeps its scenes in files of its own; `--board <board>`
  puts the picture on a board.

## What a user expects after you build something

- **A Scenario for each screen, popup, place and gameplay beat you made or changed**, so it is one click away.
  Places and beats need one; a single object (an Actor) doesn't, it is seen inside the Scenario of the place
  it stands in. A screen, scene, actor, feel or tuning file (or one config in it) names its Scenario with
  `"see": "<id>"`, and the recipe it was made from with `"recipe": "<card>/<id>"`.
- **A VFX Scenario for each effect you make or change**: the effect is one whole piece the game plays
  wherever it's needed (like a prefab an attack drops in), and a VFX Scenario shows it alone in empty space.
- **Few Configs, the ones a designer would really reach for.** One "Run speed" that drives the four speeds
  behind it beats four separate rows. Data (ids, lists of options, names, art paths) is not a Config. The
  first time, show the handful that matter; the user can ask for more.
- **Moments for the beats a player feels** (a hit, a reward, a level clear), in feel files so the user can
  tune them.
- Look lives in Scene/Actor/Screen files and the kit; code loads them and adds behaviour.

## Where things are in the app (to guide the user)

The rail on the left, top to bottom:

- **Play**: the game itself.
  - **Game view**: the running game. Over it: Play, Pause, one frame on, speed, Restart, **Pick** (press it, then click
    a thing in the game: the Inspector shows its values), Stats, pictures and clips. Only what the game's engine can do
    is there. Left side tabs: **Scenarios** (jump anywhere; the VFX group plays each effect alone; "Not checked yet" means only that
    Daichi hasn't played it by itself since it changed: … › Check it), **Configs** (tune
    numbers live: in the game's files once the user presses Save), **Actions** (buttons that change the game), **Devices** (the game on several screen
    sizes side by side; Add device picks a phone, tablet or own size). Bottom: Content, Console, Problems.
    A picked Scenario's right side: Jump to (its chapters), **Start with** (values it starts from),
    **Events** (buttons that fire while it runs), Moments (each opens its effects and **Frame by frame**, a
    strip of the moment the user can step through) and its Settings.
  - **Scene view**: opens a Scene, Actor or Screen on its own, Photoshop-like: Outliner, move/rotate/scale
    tools, Inspector on the right (its **Moments** section previews effects). A game without such files shows
    here too: the game itself, standing still at its start or at a Scenario, with its things in the list. The
    library at the bottom lists **Scenes, Actors, Screens, Kits** (Slices, Colors, Text, Fonts: each opens its
    own panel). Scene files of the engine's own, if it has them, are Scenes. What the user moves or types in
    the Scene or the Inspector is in the game's files at once, before they press Save: Save keeps it, Reset puts it back.
- **Assets**: every picture, video, 3D model, sound and font the game has, in one grid with a big preview and
  where each is used, biggest first (or A–Z). Effects are in Play › Scenarios › VFX instead. A tile's
  pencil opens a picture or video in Studio on its copy there (the game's file stays as it is). Any tile drags
  into the chat: you get its file, kind, size and what uses it. Groups come from the file's folder and from what uses it, so
  keep assets in folders that say what they are (`ui/`, `characters/`, `textures/`). 3D models are made from
  a source file with `daichi model make` (`daichi-models`).
- **Code**: the game's files in an editor. **Build**: targets and builds.
- **Study**: other games brought in and taken apart for reference, one card per game (a store page and
  the app and trailer fetched from it are one game). A game opens as one page: what it is, what it does
  well and gets wrong, a section per area drawn from its study (loops, flows, curves, screens), its
  characters, what wasn't found, and Bring to my game. **See all** lists everything it has (characters,
  screens, art, clips, sounds, docs, tables, timings) with search and filters. Games, sections,
  characters, tables, files and any part of the page (a drawing, a fact, a verdict, a number) drag into the
  chat; you get what was learned and where. A game open on a phone can be **played and filmed** into its
  clips (`daichi ref play`; a bar on its page while it plays, with Stop). Who plays is Settings · Agent ›
  **Player**: an agent (the study agent itself, or another agent picked there, which plays in rounds of
  10 minutes the study agent coaches, keeping a how-to-play notebook in `play/game-sense.md`), or
  (Direct) a model that reads pictures, at an address the user gives.
- **Design**: what the game is, as docs. **Home** shows the **Main design** (`docs/brief.md`: the game on one
  page, linking the other docs) and **Rules** (Pitch, Code, Responsive, Done and any the game adds: the
  short cards every agent reads) first, then every doc in `docs/` as a card, a tab per folder, with search and
  **New doc** (write it, ask an agent, or sketch it on the board first). Each card shows where the doc stands:
  **Draft**, **Decided** (`status: decided`; the user's **This is it** sets it) or **In the game** (a done
  feature of a release names it in `docs:`). A doc opens in its own tab as a page with its pictures in it,
  typed on like a Google Doc; **Save as** (top right, or a right-click on its card) saves a copy anywhere on the
  PC as PDF, Word, a web page, plain text or Markdown (directions, release plans and Study's docs have it too);
  its **Page / Board** switch shows it on the game's one design board instead,
  zoomed in on the items its `**Board:**` line names (the main design's is the whole board, with **Draw my
  game**, **This is my game** and **Update the docs**). A new rule is `.daichi/direction/<id>.md` with
  `rule: true` in its frontmatter and a `# Title`; the user can add one there too.
- **Directions**: how the game looks, moves and feels: Look, UI, Feel, VFX, Animation and any the game
  adds, each with **Open doc** (top right: its skill exactly as agents get it and its full direction, both
  editable) and its **recipes** as tiles (one per kind of moment or thing, like a hit or the
  buttons, step by step, with how much effort it gets: Light, Solid or Showpiece), and the questions waiting
  on it. A recipe opens in its own tab as its board (`recipe:<card>/<id>`), laid out by the agent with
  the game's art, mockups, references and notes around the cards Daichi keeps from it (Show, Steps, How it's
  made), its effort, and one button: build the missing steps or refresh
  older moments.
- **The ask box at the bottom** of Design and Directions takes anything: a clip, a picture, a link or a
  thought; a fresh session sorts it into the right recipe or doc and asks on its board when it can't tell.
  Study's takes a game to study.
- **Releases**: the plan, one release at a time: Release → Feature → Task → Build, with a board per release.
  Top right: **Auto-run** (Run keeps starting the next tasks) and **Parallel**, the most tasks to build at once (1 is one
  by one); beside it, the most this release's plan has room for, so a release may run fewer. The user can also ask any
  agent to run a task, or to run the whole release for them: it starts the tasks, answers their agents, checks and
  accepts them (`drive.md` beside the `daichi-release` skill). What it answered shows in each task's comments.
  Once an agent has started on a task, **Open agent** at the top of its panel shows that agent's terminal on the right.
  A task opens in a side panel with three tabs (four when blocked: Questions comes first, one answer box per
  blocker; "Fixed, continue" sends them once all are answered): Plan (a page to scroll, never a board: the
  task's `page.md` its agent writes, with its pictures from that board drawn in place; without one, a page
  drawn from its corner of the board. Each picture has "This is it" / "Not like this" / "Say what to change",
  beside the game's own screen; the questions sit where they matter; then the task's comments; **Expand**
  opens it big), Checklist, and Made (what it built: its Scenarios, each with Play, which opens the live game in the corner of the tasks canvas,
  and each screen it touches beside its plan picture; then the pictures it made, to approve, and the images
  and sounds its sessions wrote or made with `daichi gen`). Its Scenarios are the ones its sessions wrote.
- **Testing**: agents play the whole game, often overnight, and the user fixes in the morning. Home, like Studio's,
  has two pages: **Start** ("What should the agents test?", a box to say it, and starter cards: Full game
  check, First-time player, Long play, New release check, Quick check, Every screen size, Game feel, Shop &
  money, Saving & progress; a card starts a run with its words) and **Runs**, a card per run by name (the
  plan agent names a run first). A run's **…** menu (on its card and on its page) has Rename, Stop (stops
  every agent of the run), Show in folder and Delete. A run opens
  in its own tab as a **map**, left to right: goals → tests → the problems each test found → the fix plan,
  joined by lines that move while an agent works on them. A test with more than 3 problems shows them as one
  box; a click opens it. Pointing at a box lights up everything joined to it. On top: the step the run is at
  (Planning, Playing, Planning fixes, Fixing, All fixed), **Play** with how many at a time (1 to 10),
  **Pause**, **Resume** (how many at a time can change here too) and the next step, and the counts. A box (`T-01` test, `P-3` problem, `F-2` fix)
  opens its ticket in a pop-up over the map.
  When playing ends with problems, a sort agent starts by itself (**Plan the fixes**): it checks each
  problem against the game plan and the game, sorts it a real bug, meant to be, couldn't repeat or needs
  you (a question on its ticket, only when nothing else settles it), and writes the fix plan. The user can
  sort any problem from its ticket (**It's a bug, fix it** / **It's meant to be**); an answer to a question
  is kept in `docs/your-calls.md` so it isn't asked again. **Start fixing** makes the fixes in order, with how many at a time (fixes in one lane go one after another; different lanes, which touch different parts of the game, go together);
  each plays again what it could break. The files are in `.daichi/tests/<run>/` (the `daichi-testing` skill
  has the format).
- **Boards** (the game board, a recipe's, a release, a session, a task's corner) are one board: tools
  down the left (+ for voice notes, the live game and cards), pictures and clips, a field at the bottom whose
  words go to that board's agent with what the user picked, and ⌘C / ⌘V to copy picked items from one board to
  any other, or into an agent's terminal (it shows as `[Ref n]`; you get which items they are). A **card** shows something Daichi already has (a moment's steps, a recipe, how it plays) and is
  always current. A **storyboard** is a moment as a comic strip the user can Play full size; a **compare** is
  options side by side they pick from, with a map and table of their scores when the agent rates them (the user
  switches what the map shows and drags a dot to rescore it). On any item, and any panel or option, the user can say Yes, Not like
  this, or tap the speech bubble to tell you what to change there. **Present** (bottom left) walks through the
  board frame by frame, full screen.
- **One ask box** sits wherever an agent can help (a board, a playable, the bottom of Design, Directions and Study, Studio's
  Make): the same box everywhere, sending to that place's work. Ask Agent (the side panel) is the other way
  in and already knows where the user is.
- **Animation**: characters, props and UI pieces that move; joints and posing are here. Each move has a
  frame-by-frame plan (`moves/<name>.plan.md`) written before it is animated. A rigged character has one screen
  with **Build | Animate** at the top left of its list. **Build** is the **rest pose**, how the character stands
  before any move: the joints and pieces themselves are edited there, and its list folds into **Layers**, then
  **Joints** (each with its pieces inside), each as tall as what it holds. **Animate** lists the moves (new, describe to the agent, right-click to
  duplicate or delete) over the same joints; picking a move opens it with its timeline. Layers shows the scene
  (the pieces as layers over the master painting, `scene.json`). In Build the canvas bar holds only the drawing
  tools: Move, the picture tools, **Joints** (drag where each part bends: `joints[].at`, `tip`; drag on empty canvas
  to add a joint) and **Bend** (the picked layer's mesh: move, add and remove points, **Outline from picture**
  (traced from its edge, with Detail and Padding), **Add points where it bends**, or paint how much each joint pulls
  on them; the layer's **Bend** section on the right picks the joints it bends with, or **Use the mesh of** another
  layer: a piece's `bones`, `mesh` with `painted`, `meshOf`). A picked layer's right panel has everything it can do,
  like Spine's: Redraw and Delete in its head, **Moves with**, **Transform** (Rotate with quarter turns, Translate,
  Scale, Shear, Flip: Mirror, Upside down), **Order** (forward, back), **Bend** and **Blend**. In Animate a picked
  layer shows the same (rest pose, every move) under its keyed picture, colour, fade and order; a picked joint or
  layer fills the right panel, the pose at the playhead shows when nothing is picked, and Delay, Lean and Travel
  sit under **More**. Delete in the list deletes every picked joint and layer. A picked joint's panel's **Rest
  pose** head has **Turn** / **Shift** (drag joints on the character standing: `stance` in `body.json`). A picked joint's **Rig** section adds and sets its handles, follows and dangles
  (`handles`, `follows`, `dangles` in `body.json`). The Joints list shows each joint with the pieces that move with
  it inside (a piece's `joint`; drag a piece onto a joint to change it), the same in Build and Animate. There the
  user also renames, copies, splits, deletes and re-hangs joints (a delete takes the joints and pieces under it, like Spine; a rename or delete reaches the body,
  the scene and every move; the search box's filter menu shows only joints, pieces or what the move keys, and
  has **Find and rename…** to swap a word in every joint name at once), and hides or locks joints on screen only; right-click › **Colour…** sets a bone's
  colour (`joints[].color`), **New hit box** / **New point** add one on the joint, and a layer's **New mask** starts a
  mask there (`hitboxes`, `points`, `masks` in `body.json`; listed under their joint, edited on the canvas with the
  Joints tool, set on the right; a move's **Bend** tool keys a hit box's corners). On the canvas, in both modes,
  bones are drawn in their joint's colour; the block bottom right shows or hides bones, pictures and **Others** (hit
  boxes, masks, points), lets them be picked or not, and shows every bone's **Names** (click a
  name to pick it); the row along the bottom shows the picked joint's chain from the root (click one to pick it);
  hovering a piece in a list shows its picture large and lights it on the canvas. Under the list, **Pictures** holds image files the
  user dropped in that aren't on the canvas yet (pieces with an `image` but no `x`/`y`). A pose dropdown picks Main
  or another pose to arrange the pieces in (`masters` in `scene.json`); **New pose…** makes one over the main
  painting, named by the user. Outfits are edited in Build: the Outfit menu ticks one or several to wear
  together (a lower one covers a higher one where both set a piece; edits go to the lowest worn), and the
  user edits its layers there like the base look (`outfits` and a piece's `outfit` in `scene.json`); a move has the
  same menu to watch them in.
  A picked joint's panel, in both modes, has its numbers (**Turn**, **Move**, **Size**, **Slant**, measured from
  its Parent or the World; in Build they set `stance`, in a move they key the frame), **Follows** (`inherit`) and
  its colour. **Children stay put** (and in Build's Turn/Shift, **Pictures stay put**: only the bone moves, `at`
  and `tip`) changes how turning and moving work; Alt+1–9 keeps a pick, Shift+1–9 brings it back.
  In a move the user keys parts by hand (click the art, drag, arrow keys; copy a pose onto other parts; slide,
  copy, stretch and ease keys on the timeline, or bend them in its **Curves** view): those keys are the move's
  `curves`, on top of its poses. The timeline's toolbar works like Spine's: Filter, Select, Key shown; Copy, Cut,
  Delete, Paste; Stepped, Linear, Bezier; **Shift** (later keys come along), **Offset** (keys wrap round the loop
  with a key where it loops), **Adjust** (moving a part moves all its picked keys); loop Start and End. Picking a picture in the list keys its picture swap, colour, fade and draw order
  at the frame (`looks`, `colors`, `order`); a picked joint's **Rig** section keys its follows' and paths'
  amounts (`follows`, `paths` in the move). A move's **Bend** tool drags a meshed picture's points at the frame
  (bend keys, `deforms` in the move). A sound beat picks one of the game's sounds (its wave shows on the
  Beats row), and any beat can carry a Value the game reads (`data`). Playback (beside Play) has speed, poses only, and playing into
  another move to see the blend; Ghosts has options on right-click; **Build pose** shows the character as Build made it, to match a move's first and last frames to it; Shift-drag the ruler to loop a part; on a loop move, right-click the
  timeline › **Shift loop by…** slides every key N frames, wrapping round (a second walker out of step). One Save writes every
  edit, and every save rebakes the game's copy (`<id>.rig.json`, or the pictures of `<id>.sheet.json`) by itself, so never edit or post-process that file: the user's next
  edit replaces it. Size goes in `atlasScale` (`character.json`).
- **Studio**: videos, ads and screenshots. **Reskin**: a new look, story or pace for the game.
- **The game's tabs** (below Daichi's fixed ones): **Economy** and **Progression** (currencies, prices, curves,
  unlocks), **Live ops**, **Monetization**, **Retention** (running the live game), and any tab the game adds.
  Each has Daichi's own pages; when the user asks, an agent can add a custom page (`views/<id>.html`) in
  Daichi's look unless the user wants another. Retention opens on where most players quit; its **More** menu
  holds Try a change, Player types, Replays, A/B tests, Steps and levels, Agent help and custom pages.
- **Settings** (top right): agents, budgets, project (its engine too), appearance, and **Tabs**: which tabs show on the left
  (only Play, Assets, Releases and Animation start on; Play is always there; **Add tab** at the bottom of the left opens it),
  and **New tab**, where the user names a tab and says what it should show, and an agent builds it (a game
  section, below). Most screens have the agent chat dock; the user can drag almost anything on screen into it, and
  you get each `@kind:id` with what it is and where it lives. When a new Daichi version is out, an **Update**
  button shows at the far top right; it downloads only when clicked, then offers a restart.
- A yellow dot means **new or updated** since the user last looked: a scenario, action, config, character,
  video, playable, skin, design doc or asset (picture, sound, model, effect…). The dot leads to the thing: the tab on the left, the tab inside it
  (Play's Scenarios, Configs, Actions; the doc in Design), then the thing itself (in Play, in a "New and
  updated" group on top); it goes once the user has seen it. **What's new** (the sparkle, top right) lists
  each one by name and opens where it is. In the agent chat dock, the sparkle at the top shows as cards
  what that agent's session made or changed (scenarios, actions, configs, characters, videos, docs) and
  opens each; it has a yellow dot when there is something made since the user last opened it.
  Daichi clears old chats by itself: an art agent another agent started goes a few hours after it
  finished, and any chat after 30 days with nothing new (not one on a release task). What they made stays,
  and their spend still counts.

## The game's tabs

Each game lays out its own tabs in `.daichi/tabs.json` (without it: one "Grow" heading); the rail follows the
file as soon as it changes:

```json
{ "groups": [{ "name": "Tune", "tabs": ["economy", "progression"] },
             { "name": "Run", "tabs": ["liveops", "monetization", "retention", "seasons"] }],
  "hidden": ["liveops"], "names": { "economy": "Shop & coins" } }
```

Ids are the built-in tabs above or the game's own tabs. A new tab is `daichi section new <id>` (its folder in
`.daichi/sections/<id>/`, pages in `views/`); place it in `tabs.json`, or it joins the last heading. Arrange tabs
when the user asks or when a new tab needs a home. Daichi's own tools above stay where they are.

When the user asks where something is, or what Daichi can do, answer from this map in plain words ("open Play,
then Scenarios on the left").
