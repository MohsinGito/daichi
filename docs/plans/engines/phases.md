# Any engine: the phases

**[refactor.md](refactor.md) wins over this page**: other phases, in another order. Read this one for the why.

23 December 2026 · plan only; nothing here is built. [pattern.md](pattern.md) says **how** engines join Daichi. This page says **in what
order** we build it, what each phase needs, and how we know it is done. [bring-an-engine.md](bring-an-engine.md) is the guide an agent reads.

Marks: **[ran]** tried for real, **[read]** read in the code, **[think]** a judgement.

## 1. The idea in short

**One good engine pack per engine comes with Daichi. Anyone can make a better one, use it, and pass it on. Every game keeps its own copy.**

**Engine pack** (or just "pack") is the word everywhere: plans, code, agents' texts. Not "adapter": that already means a game's own functions for live numbers
(`.daichi/adapters/`). On screen the user reads only the engine's name: "Babylon.js, from Gem Roller".

| Where an engine pack comes from | Who it is for | Phase |
|---|---|---|
| **Made by your agent**, for an engine Daichi doesn't know | you, today, without waiting for us | 2, 3 |
| **From another game of yours** | your second game in that engine: nothing to teach again | 4 |
| **From your team**: it sits in the game's folder, so it comes with the game | everyone who opens that game | 2 |
| **Built into Daichi** | everyone; the one we look after | 5, 7 |
| **From a link** somebody gave you | people who want a different or better one | 6 |

### Why not only one per engine

- We can't look after every engine, and not every version of one. Godot 3 and Godot 4 need different packs.
- What makes one pack better than another is mostly its **guide**: what it teaches the agent about building well in that engine. People who
  know an engine deeply will write better guides than we do.

### Why not a shop

- A shop needs accounts, reviews, a server and somebody to watch it. A link and a page with a list do the same job while there are few.
- Ten half-good packs for one engine help nobody. So the way to be "the official one" is to **improve the built-in one**: send the change to
  Daichi, and everybody gets it with the next update.

### What it does for the person making a game

| Today | After phase 3 | After phase 4 | After phase 6 |
|---|---|---|---|
| Phaser or Three.js, or Daichi can't help | any engine: press "Teach it" once, then play, jump to moments, drag numbers | the second game in that engine starts ready | start with what the best people in that engine already worked out |

The agent also gets better with use: what it learns while making the game goes into the guide, and the next agent, the next game and the next
person start from there.

## 2. What must be true so a pack can be passed on

**A pack must not know the game it was made in.** Today the two trial ones nearly manage: of their 673 lines of code and facts, about 645 name
nothing of the game [read, counted]. The rest (live values like "gems left", the line that imports the game) and half of each guide are about
that one game. So we split them from the start, while no pack exists yet:

```
.daichi/engine/        the pack. Says nothing about this game. Can be swapped, updated, shared
  engine.json  link.ts  guide.md  …
.daichi/game/          this game's side. Never touched when the pack is swapped
  link.ts              hands the running game to the pack; the live values
  guide.md             this game's files, its Scenarios, what goes wrong here
```

```ts
// .daichi/game/link.ts
import { connect } from "../engine/link";
connect(() => import("../../src/main").then((m) => m.game), { watch: (game) => ({ "gems left": game.gemsLeft }) });
```

Daichi loads `.daichi/game/link.*` when it is there, else `.daichi/engine/link.*` (an engine that can be found without the game's help needs no game
side). Both guides become the one skill agents read, the engine's first. **[think]: this split was not tried yet; phase 2 proves it.**

## 3. The phases

| | Phase | What you can do when it is done | Size |
|---|---|---|---|
| **0** | A safety net | nothing new; we can prove Phaser and Three.js didn't change | 3 files |
| **1** | Daichi stops guessing the engine | open a game made in any engine without Daichi refusing it | about 20 files |
| **2** | An agent can bring an engine | an agent joins any engine to Daichi, through commands | about 22 files |
| **3** | You can see and press it | **the whole idea works in the app: "Teach it", play, sliders, scenarios** | about 18 files |
| **4** | Use it again | your next game in that engine starts ready | about 6 files |
| **5** | Built-in: PixiJS and Babylon.js | two more engines ready without teaching; **Daichi's 2D characters play in web engines**; the kit becomes a promise | 2 folders, 13 texts, about 5 files |
| **6** | Pass it on | use a pack from a link, get a newer one, go back | about 8 files |
| **7** | Built-in: engines with their own build | Godot first, with Daichi's characters as pictures; then Cocos; Unity and Unreal when their owners allow it | 1 folder each, about 4 files |

- **Phases 0 to 3 are the product.** After 3 we can show it to people. Stop there and it is already worth it.
- 4 is small and follows directly. 5 and 7 can go on side by side with other work, one engine at a time.
- **6 comes after 5 on purpose**: once strangers' packs exist we can't fix them for them, so the kit must have stopped moving first.
- After every phase: `npm run lint && npm run typecheck && npm test`, and phase 0's script gives the same answers for Phaser and Three.js.

---

### Phase 0. A safety net

**Why:** no test today plays a real Phaser or Three.js game through the link, and none opens Play or Scene view.

| Build | Where |
|---|---|
| A script that plays a real game through the link and writes down every answer. Run on the demo (Phaser) and a small Three.js game | the trial's `check.mjs` (131 lines) is that script; it goes to `scripts/` |
| Tests that pin `engineOf`, `clientFile`, the script tag, `isOwnedContent` | `runtime/src/vite/link.test.ts`, new |
| Pictures of Play and Scene view for both games | by the same script |

**What we need**
- The work of 23 December merged into `dev` first (it is saved on the branch `agent-run-releases`). Else "before" isn't a fixed point. These plans aren't in git yet.
- A small Three.js game to keep in the repo as a test. There is only a Phaser demo today.
- A **Phaser game in a subfolder** (its `package.json` isn't the one at the top). It works today and the later phases could break it (phase 2).

**Done when** the script runs twice on the same code and gives the same answers both times.

---

### Phase 1. Daichi stops guessing the engine

**Why:** four places decide the engine and they disagree, and a game that says `"engine": "godot"` can't be opened at all [ran].

| Build | Where |
|---|---|
| The engine's id is text, not a list of three | `crates/project/src/config.rs`, both `project.schema.json`, `crates/cli/src/main.rs`, `api.rs`, `handlers.rs`, `stage.rs`, generated types |
| `EnginePack` and `load(root, id)`: the game's `.daichi/engine/`, else the built-in one, else "other". Kept on `Project`. Same way sections load from a game's folder today | `crates/project/src/engine.rs` (new), `project.rs` |
| `engines/phaser/`, `engines/three/`: they point at today's code; nothing moves. Both say `"can": ["all"]` | new, built in with `include_str!` |
| One place decides. The others ask it | `init.rs`, `loader.rs`, `runtime_pkg.rs`; `vite/link.ts` gets the client's path |
| The name, the unit, "Daichi can draw this engine's scenes itself" come from the pack | `show/mod.rs:394`, `prompts/brief.rs`, `Welcome.tsx`, `settings/Project.tsx`, `SharedScene.tsx:147-156` |
| The engine is looked up again when an agent adds one. Today an empty folder stays "other" for ever | `daemon/project.rs`, where `package.json` changes are already seen |
| **An older Daichi stays usable.** Its list of recent games is read all or nothing, so one unknown engine name empties the whole list [read]. In that list we keep writing `phaser`, `three` or `other`, and put the real name in a new field old versions skip | `api.rs` `RecentProject`, `daemon/mod.rs:213-225` |

**What we need:** phase 0. Nothing else.

**Done when**
- The Phaser and Three.js answers are the same as before, the subfolder game's too.
- A game that says `"engine": "anything"` opens.
- The recent list written by the new version is read by 0.5.0 without losing a game.

**Release this phase alone, before any new engine name is ever written.** Then only versions older than it can't open such a game.

---

### Phase 2. An agent can bring an engine

**Why:** this is the heart: the kit, the folder, the guide. No new screens yet.

**The kit and the folder**

| Build | Where |
|---|---|
| The kit: the page's clock, `join`, the two ways in. The prototype is 606 lines and works | `runtime/src/kit/` (new), `runtime/scripts/build-lint.ts` builds `kit.js` |
| What the two test agents hit in it: `ready` called again is ignored; Scenario and Action hooks don't get the inputs' defaults; "took it" is said when nothing changed | the kit |
| Daichi's Vite plugin loads the game's side, else the pack's `link`, and `vite.mjs` | `runtime/src/vite/link.ts`, `runtime_pkg.rs` |
| **No pack: today's client only when `phaser` or `three` can really be found from the game's own folder; else none.** The first plan gave every game without a pack no client. That would switch Daichi off for Phaser games that work today: Phaser in a subfolder or a shared package is recorded as "other", and only the Vite plugin's guess saves it [read] | `runtime/src/vite/link.ts:65-77` |
| A pack changed: Daichi reads it again | `daemon/project.rs`, beside where sections reload |
| `skip` and `code` reach the watcher and the index. Without it Godot's or Unity's cache floods Daichi | `daemon/project.rs:23-34, 962`, `index/src/scan.rs` |
| `.daichi/kit/` is a copy Daichi makes: it stays out of the game's git | `crates/engine/src/git_ignore.rs`, one line |
| A numbers file changed on disk reaches games that aren't on Vite | `daemon/project.rs`, `apply_to_games` also sends `reload` |

**A release for the new engine** (was in no step)

| Build | Where |
|---|---|
| A folder without `package.json` can have a release target when its pack says how to build | `builder/web.rs:111` `detect` |
| The build command and its folder: the target's own settings, then the pack's `build`, then today's guess | `build_cmd`, `output` in `builder/web.rs` |
| "Node is missing" isn't said for an engine that doesn't build with Node | `doctor` in `builder/web.rs` |

**What agents read and use**

| Build | Where |
|---|---|
| `sections/make-brief.md` in neutral words, Phaser's part from its pack. It is in every job, and today tells a Godot agent to write Phaser content. The other 13 texts wait for phase 5 | `make-brief.md`, `prompts/brief.rs` |
| Both guides become the skill `daichi-engine`. Each shared skill whose code depends on the engine gets one line: "How to write these in this game's engine: `daichi-engine`" | `skills.rs`, the way Direction cards are woven in today |
| The skill [`daichi-bring-engine`](bring-an-engine.md) and one job, "Set up the engine" | `sections/`, `skills.rs`, `sections/play/section.json` |
| `daichi link`: shows what the running game has said and when; opens the agent's own hidden copy; sends one message. It shows, it doesn't judge | `rpc.rs`, `handlers.rs`, `crates/cli/src/link.rs` (new) |
| False warnings for other engines: "no code loads this sound" looks for Phaser's calls in every game; "no player" asks for Daichi's loader | `checks/mod.rs`, `game_rig.rs`: only when the engine is Phaser or Three |

**Safety**

| Build | Where |
|---|---|
| The game's own check commands and Actions stop getting Daichi's main key. Small today, not small once packs travel | `checks/gate.rs:50`, `actions.rs:124`: take `DAICHI_TOKEN` out, as `procs.rs` does |

**What we need**
- The rule in `CLAUDE.md` and `CONTRIBUTING.md` changed (section 4). Agents who build this read it first.
- Two finished games Daichi has never seen: one web, one not. Gem Roller (Babylon.js) and Dodge the Creeps (Godot) from the trial will do, plus **a second
  game for each engine** to prove the split.
- Godot 4 with its web export templates on this PC. It isn't in the normal place now; the trial had its own copy.

**Done when**
- An agent with only the guide joins both games again, with this text and this folder split.
- **The same `.daichi/engine/` folder, not one letter changed, works in the second game.** This is the test of "can be passed on". If it fails, we fix the split
  here, while it is still free.
- A release of the Godot game is made with Daichi's Build, and `daichi` is nowhere in it.
- The set-up job was tried with Codex too: it works inside a fence that may block Godot's own cache folder and downloads [think].

---

### Phase 3. You can see and press it

**Why:** until here only agents can use it. The [mockup](https://claude.ai/artifact/Sc3JH5MsSrwPwYGusxi8ax) shows these screens.

| Build | Where | Mockup |
|---|---|---|
| **One call, `engine.list`**: which engine this folder has, and which packs are there to pick. It only reads files | `rpc.rs`, `handlers.rs`, `api.rs` | 1 |
| The row when starting a game, only when nothing was recognised: 2D or 3D, then the engine, "Another engine…", or "Not sure yet" | `OpenProjectDialog`, `projectActions` | 1 |
| "Daichi doesn't know this engine yet" with **Teach it**, which starts the job | `SharedGame`, `SharedScene`, `RunState` | 2, 3 |
| Buttons follow `can`. **Nothing said means "it only plays"**, so a half-done pack shows no dead buttons. Phaser and Three.js say `all`, which is exactly today's app. When a game without a pack joins and says it is Phaser or Three.js, that counts | one hook in `data/project.ts`; `GameView`, `Capture`, `PlayArea`, `SceneEditor`, `SharedScene` | 4, 5 |
| No more waiting for ever: "Starting the game…" goes when the page is up; Scene view says it needs the link | `RunState`, `SharedGame`, `GameFrame`, `SharedScene` | |
| Scene view of a game without scene files shows the game itself, paused. Today it says "Nothing to edit yet" beside a full list [ran] | `SceneEditor`, `SharedScene` | 6 |
| Values of any engine's things | `FieldsInspector.tsx` (new), first branch in `SceneEditor` and `LiveInspector`; Phaser never reaches it | 6 |
| **`copies: 1`** (was in no step): no hidden second copy, Scene view uses the running game, several screens at once and side by side aren't offered | `SharedScene.tsx:94-109`, `DevicesView.tsx`, `configs/SideBySide.tsx` | |
| `axes` and `unit`: X, Y or X, Y, Z. Also repairs three faults Three.js games have today (pattern, section 4) | 13 small places | 6 |
| Settings › Project: the engine, where its pack came from, what works, and a button to add more | `settings/Project` | 7 |
| `sections/daichi-skill.md` says what is new, so agents can guide users | one text | |

**What we need:** phase 2, and your eyes on the real screens.

**Done when**
- You take a game in an engine Daichi doesn't know, press Teach it, and play one Scenario, without typing a command.
- For Phaser and Three.js every screen looks the same as phase 0's pictures (apart from the three repaired faults).

**This is the first version to show people.**

---

### Phase 4. Use it again

**Why:** the first game taught Daichi the engine. The second one shouldn't have to.

| Build | Where |
|---|---|
| The list when starting a game also shows **packs from your other games**: "Babylon.js, from Gem Roller". No new storage: Daichi looks in the games it already remembers | `engine.list` in `handlers.rs` |
| `daichi engine`: what is used here, where it came from, what works. `daichi engine use <built-in name, or a folder>`: copies the pack in. `daichi engine back`: the one before | `crates/cli/src/engine.rs` (new), `crates/engine/src/engine_pack.rs` (new) |
| Swapping keeps what was there in `.daichi/local/engine-before/`. `.daichi/game/` is never touched | the same |
| The same two buttons in Settings › Project: **Change**, **Go back** | `settings/Project` |
| The set-up job, when a pack is already there: only write this game's side | `bring-an-engine.md` |
| The pack remembers where it came from: `"from"` in `engine.json` | `engine.rs` |

**What we need:** the two second games from phase 2.

**Done when** a new Babylon.js game started with "from Gem Roller" plays its first Scenario, and the agent only wrote files in `.daichi/game/` (plus the game's own).

---

### Phase 5. Built-in: PixiJS and Babylon.js

**Why:** the most asked web engines, ready without teaching. And two real engines tell us whether the kit is right before we promise anything.

| Order | Engine | Why there | Plan |
|---|---|---|---|
| 1 | **PixiJS** | 2D, most used after Phaser; smallest | [pixijs.md](pixijs.md) |
| 2 | **Babylon.js** | 3D; a full one was made in the trial | [babylon.md](babylon.md) |
| then | **PlayCanvas** | 3D; has an official door for tools | [playcanvas.md](playcanvas.md) |
| later | React Three Fiber (already Three.js to Daichi; needs its own guide) · Excalibur, melonJS, LittleJS, plain canvas (small, alive, free) · KAPLAY (its next version, 4000, is still an early test version; a trial pack for 3001 exists) | when somebody asks, or as a first pack from somebody else | |

Each is **one folder in `engines/` and no change in Daichi** (the characters part below is built once, for all of them). If one needs more, the pattern is wrong and
we fix the pattern.

| Build | Where |
|---|---|
| `engines/pixi/`, `engines/babylon/`: facts, link, guide | new |
| A small finished game per engine, in the repo. It proves the pack, and it is what "start from an example" can copy later | `engines/<id>/demo/` |
| The other 13 shared texts, one at a time: neutral words, the engine's part added at the end. Test, content, config, play, ui, feel, audio, art, animation, build. Economy, monetization and retention get one line: "the code here is for Phaser and Three.js". Tried on two texts: a Phaser agent reads 0 to 4 % more, all 14 code examples kept word for word [ran] | `sections/**`, `skills.rs` |
| **The kit is frozen**: `KIT = 1`. From here hooks are only added, never changed | the kit, `bring-an-engine.md` |

**Daichi's characters in web engines** (was in no phase)

Making a character is the same for every engine: painting, bones, moves, outfits and films are Daichi's own. What differs is how it plays in the game:

| Kind | In the game | Today |
|---|---|---|
| 2D character with bones | Daichi's player works out every frame; the engine only draws the pieces | plays in Phaser, and in Three.js games on `@daichi/runtime`. In a plain Three.js game it can't, though the drawing exists: the player isn't copied in [read] |
| Sprite sheet | the agent loads the sheet the engine's way | the same everywhere |
| 3D model (`.glb`) | the engine plays its moves itself | the same everywhere. Daichi shows it and sets speed, scale and events; no editing of bones |

The player has no engine in it: 16 KB zipped, runs without a page [ran]. PixiJS drew Daichi's characters exactly with 40 lines [ran].

| Build | Where |
|---|---|
| `daichi content add` copies the player **without a drawing part** into any JavaScript game, and beside it the pack's `characters.ts`. It becomes the game's own code, as in Phaser games today, so a release needs nothing of Daichi's | `loader.rs:34` `EXTRAS`, a small new entry in `runtime/src/` |
| `characters.ts` in a pack, optional: draws the pieces, and gives the same words as in Phaser: `load`, `add`, `play`, `queue`, `wear`, and the beats of a move | `engines/pixi/`; three.js gets the one it is missing, from `three/rig.ts` |
| "This game has no player for your character" is an error today for every engine but Phaser, and its advice can't clear it. It asks the pack instead (`characters` in `can`); without one, the Animation tab says in plain words that this engine can't play it yet | `game_rig.rs:353-380`, `characters.rs:236` |
| The guide says how a pack gets `characters.ts`, so an agent can add it to any web engine | `bring-an-engine.md` |

Babylon.js starts without it: its characters are 3D models. A flat character in a 3D world can come when a game wants one.

**What we need:** the changed rule in `CLAUDE.md`. One of our own rigged characters to test with (demo characters aren't allowed in games). For PixiJS: a choice how much of its big plan we take now (advice: the list, clicking and values; not writing back into code).

**Done when**
- Both demo games pass phase 0's script, and an agent builds one feature in each and never writes Phaser code.
- The same character plays the same move in Phaser, PixiJS and a plain Three.js game, and the pictures match Daichi's own.
- You change a move in the Animation tab, and the running PixiJS game shows it.
- The Phaser player's files are the same as before.

---

### Phase 6. Pass it on

**Why:** let people who know an engine better than us help everybody.

| Build | Where |
|---|---|
| `daichi engine use <link>` and the same in Settings: fetches the folder from a git link (GitHub or any other), copies plain files only, runs nothing, and writes the link and its exact version into `"from"`. A `demo/` folder stays behind | `engine_pack.rs`; Daichi already uses `git` |
| **Before it is copied, the person sees what they get**: the engine, who the link belongs to, what works, which command it will start, and the guide to read. One line: "This runs on your computer. Only use one from somebody you trust." Then **Use it** | `settings/Project`, the folder dialog |
| **Get the newer one**: the same link again. The old one stays one click away (Go back) | the same |
| `"kit"` in `engine.json`: the kit it was made for. A newer one than this Daichi has: the card says "made for a newer Daichi" | `engine.rs`, `settings/Project` |
| `"madeWith"`: the engine version it was made with, shown on the card (Godot 3 or 4 matters) | the same |
| The guide says how to share: check that nothing of the game is inside, put the folder in a repository of its own with a licence, give the link. Only when the user asks | `bring-an-engine.md` |
| **The list**: one page in Daichi's repository, one line per pack: engine, link, who, what works. Adding one is a pull request with one line. "See what others made" opens it | `engines/README.md` |
| How one becomes built-in, in `CONTRIBUTING.md`: the folder, its demo game, the script's answers | `CONTRIBUTING.md` |

Left out until somebody needs it: accounts, stars, reviews, a search in the app, updates by themselves, one pack building on another.

**Safety, said plainly.** A pack is a program, like any package or plugin people install: Daichi can't promise a stranger's is harmless. What we do:
- Fetching runs nothing. Its programs start when the person opens Play, Scene view or a build, never before.
- It never gets Daichi's main key, only the one that opens this game's link.
- Its guide is read by the person's agent, so a bad one could ask the agent for bad things. That is why the person sees it first, and why
  **agents never fetch a pack from the internet by themselves**: they tell the user about it.
- Nothing updates by itself, so a good pack can't turn bad overnight.

**What we need:** the frozen kit from phase 5. One or two people outside who want to try it.

**Done when** somebody who isn't us makes a pack, puts it behind a link, and a second person plays their own game with it.

---

### Phase 7. Built-in: engines with their own build

A user's agent can already bring these after phase 3 [ran for Godot]. This phase is only about having them ready.

| Order | Engine | How it is a page | What we need first |
|---|---|---|---|
| 1 | **Godot** | its web export | Godot on the PC; your answer: may Daichi fetch it after one click? The trial's pack knows 2D only: 3D things must be added [read] |
| 2 | **Cocos 4** | its web preview | it is a beta; wait or accept surprises |
| 3 | Defold, GDevelop, Bevy, LayaAir | web export | when somebody asks, or from somebody else |
| 4 | **Unity** | a card with the picture, beside Unity's own window | Unity's written yes ([unity.md](unity.md), section 3) |
| 5 | **Unreal** | its own stream | somebody accepts Epic's licence on one PC |

Construct is closed; only an exported page could be shown. Left out.

**Daichi's characters in Godot and the others that aren't JavaScript** (was in no phase)

They can't run Daichi's player, and writing it again in each language is large. So they get **pictures**: every move filmed, packed into one sheet.

| Build | Where |
|---|---|
| `daichi anim export <id>`: one sheet and one small file that says which picture belongs to which move, how fast, where the feet are, and the beats. Daichi films moves already [read]; nothing packs them for a game yet | `anim.rs`, `anim_tool.rs`. It names no engine |
| The pack turns that into the engine's own file. Godot: a `SpriteFrames` for an `AnimatedSprite2D` | `engines/godot/` |
| When the user changes a move, the export is made again, as the Phaser file is today | beside where `<id>.rig.json` is baked again |

What pictures can't do, and the Animation tab says so: moves don't blend into each other, hair and cloth don't follow the game, each outfit is a sheet of its own, and
long or large characters make heavy files. If a real game needs more, look at writing the player in Godot's language then ([godot.md](godot.md), section 8).

**Done when**, for each: its demo game passes phase 0's script, and a release from Daichi's Build runs outside Daichi. For Godot also: a character made in Daichi walks in
the demo game, and a changed move arrives there.

## 4. What we need from the owner

| | When | What | Our advice |
|---|---|---|---|
| 1 | before phase 0 | merge the branch `agent-run-releases` into `dev`, and save these plans in git | yes |
| 2 | before phase 2 | **the rule** in `CLAUDE.md` and `CONTRIBUTING.md`: "Games are web only (Phaser, Three.js). Never build with Unity, Godot or Cocos." | change it to: "Daichi knows no engine. What it knows is in an engine pack: built-in in `engines/`, or the game's own in `.daichi/engine/`. Never put an engine's name in Daichi's code." |
| 3 | before phase 4 | one built-in per engine, and anyone can swap in their own | yes: section 1 |
| 4 | before phase 7 | may Daichi fetch Godot by itself after one click? | yes |

## 5. Risks

| Risk | What we do |
|---|---|
| Phaser gets worse without anyone seeing | phase 0, `can: all`, and the subfolder game among the tests |
| A pack works in the game it was made in and nowhere else | the split from day one; phase 2 isn't done until one folder works in two games |
| The kit must change after people built on it | two more engines first, then freeze, then share: 5 before 6 |
| Five weak packs for one engine | one built-in, and improving that one is the easiest way to reach everybody |
| A stranger's pack does harm | section "Safety" in phase 6. It lowers the risk, it doesn't remove it |
| Someone changes a fetched pack, then gets the newer one | theirs is kept (Go back). The guide says: what is only for this game goes in `.daichi/game/` |
| A pack dies because its maker left | every game has its own copy, so it goes on working; anybody can take it over (licence) |
| A character looks different in another engine | pictures side by side with Daichi's own, per pack (phase 5) |
| Picture characters are too heavy for a phone | not measured; smaller pictures and fewer frames a second first |
| The 13 texts take long | they don't block phases 2 to 4; one at a time |

## 6. Not tried yet

- The split into `.daichi/engine/` and `.daichi/game/`, and one pack in two games.
- Characters: the PixiJS drawing ran only in its own small trial, not through a pack; no sheet was ever exported to Godot.
- A weaker agent than the trial's. Codex and the others doing the set-up job.
- macOS and Windows. Big games. Fetching from a link.
- Everything in phases 4 and 6 is design; no line of it was run.
