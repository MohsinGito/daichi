# Godot 4 in Daichi

23 December 2026 · plan only, nothing here is built. Builds on [README.md](README.md).
**[ran]** = run on this PC with Godot 4.8 stable. **[doc]** = read in Godot's docs or source at 4.8. **[think]** = not
proven; the steps test it. "The link" is Daichi's script inside the running game. "The helper" is Godot's editor
running without a window.

> **Read [pattern.md](pattern.md) first; it wins.** What this plan found out about the engine stands. How it joins Daichi (its own clock and
> client files, `Engine::…` in Rust, `can` in `hello`) is replaced by an engine pack and the kit: pattern, section 9.

## 1. In short

- A Godot game made with GDScript (the language most people and agents use) can play **inside Daichi's Game view, like a
  Phaser game does today**. Not in a separate window. We ran six of Godot's own demo games this way, 2D and 3D, at 57–60 frames a second.
- Nearly all of Play works the same: Scenarios, Actions, live Configs, pause, step, slow motion, phones, clips, old and new side by side.
- After a change to code or a scene, the running game shows it in about 1.3 seconds. After a change to the project's settings, about 5.
- Scene view can show a scene, pick things, and save changes exactly as Godot's own editor would.
- Games in **C#** can't run in a page: Godot itself doesn't support it. They play in their own window; the panels still work.
- Games that need Godot's best 3D graphics look plainer in the Game view, or play in their own window.
- Daichi's 2D characters come in as picture frames at first, not as living bones.
- It needs Godot on the PC. Daichi can fetch it (free, open source, no account). Nothing of Daichi's goes into the game.
- Size: the page way is a medium job. The window way for C# is a second, smaller one.

## 2. What we checked

Everything marked [ran] used `4.8.stable.official.6b1d9928d` on Linux, from the official GitHub release, SHA-512 checked. Games drew on a
private display with no window on the user's screen (`mutter --headless --virtual-monitor`) or in headless Chrome.

| # | Fact | Sure | Where |
|---|---|---|---|
| 1 | 4.8 is the newest stable, 10 December 2026. 4.7.2 is from August | doc | [release](https://github.com/godotengine/godot/releases/tag/4.8-stable) |
| 2 | An unmodified debug web export runs in Chrome. The page can add files to it before it starts (`engine.copyToFS`) and an `override.cfg` whose `[autoload_prepend]` loads our script first | ran | [Engine class](https://docs.godotengine.org/en/stable/tutorials/platform/web/html5_shell_classref.html) |
| 3 | First message from the game after opening the page: 0.7–1 s small games, 1–4 s for the official demos, 2–3 s for the very first one. Page reload on a Scenario: 0.6–0.8 s | ran | |
| 4 | A headless editor kept open makes a new game pack in 16–130 ms after a change. A fresh `--export-pack` each time takes 2–6 s | ran | [EditorExportPlatform](https://docs.godotengine.org/en/stable/classes/class_editorexportplatform.html) |
| 5 | That needs no `export_presets.cfg` in the game: `EditorExportPlatformWeb.create_preset()` | ran | same |
| 6 | The web template without threads needs no special server headers | ran | [web export](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) |
| 7 | Web always draws with the Compatibility renderer | ran, doc | same |
| 8 | C# can't be exported to web in 4.8. The .NET editor can't export any game to web, even one without C# | doc | [source](https://github.com/godotengine/godot/blob/4.8-stable/platform/web/export/export_plugin.cpp) `has_valid_export_configuration` |
| 9 | A C# game plays natively with the same GDScript link and Scenario files. Build 1.0 s, start 1.1–1.7 s. Needs the .NET 10 SDK | ran | |
| 10 | Godot's debugger speaks over WebSocket, also in a page (`--remote-debug ws://…`). `scene:suspend_changed`, `scene:next_frame`, `scene:speed_changed`, `scene:debug_mute_audio` work in both | ran (mute: accepted, not listened to) | [source](https://github.com/godotengine/godot/blob/4.8-stable/scene/debugger/scene_debugger.cpp) |
| 11 | Suspend can't be called from GDScript, only through the debugger | doc | same |
| 12 | While suspended, `SceneTree.process_frame` still fires, so the link still hears Daichi | ran | |
| 13 | A script error doesn't throw. The function returns null and the caller goes on. `Logger._log_error` gets the error with its stack | ran | [Logger](https://docs.godotengine.org/en/stable/classes/class_logger.html) |
| 14 | With a debugger attached, a script error freezes the game, unless started with `--ignore-error-breaks` | ran | |
| 15 | `.json` files load as a `JSON` resource, one shared object per file. Changing it in place shows at once | ran | [JSON](https://docs.godotengine.org/en/stable/classes/class_json.html) |
| 16 | **`const X := preload("a.json")` is frozen at compile time**: `X.data.speed` never changes live. Same for `.tres`, and for an inline `preload()` | ran | |
| 17 | JSON numbers are always floats: `match` on an int misses, an int Dictionary key misses, `str()` gives `5.0` | ran | |
| 18 | The editor saves 34 scenes of four official demos back byte for byte the same. One changed value is a one-line diff | ran | [tscn](https://docs.godotengine.org/en/stable/engine_details/file_formats/tscn.html) |
| 19 | `res://.daichi/` is not exported. `load("res://.daichi/…")` works in a native run | ran | |
| 20 | Daichi's own page clock (`crates/engine/src/show/clock.js`, unchanged) steps a Godot page frame by frame. Two runs gave the same pictures, with physics, tweens and random colours | ran | |
| 21 | Input recorded by Daichi's `take.ts` and replayed gave the same result in a Godot page | ran | |
| 22 | The 10 MB web template can be read out of the official 1.3 GB archive with range requests, same bytes as the checked download | ran | |
| 23 | `godot` ends with exit code 0 even when scripts failed | ran | |
| 24 | `--check-only --script x.gd` wrongly fails for files that name an autoload. Loading each file in the helper doesn't | ran | |
| 25 | A helper killed in its first ~2 s leaves `user://.recovery_mode_lock`; the project manager then offers Recovery Mode | ran the file, doc the offer | [source](https://github.com/godotengine/godot/blob/4.8-stable/editor/project_manager/project_list.cpp) |
| 26 | An open Godot editor looks for changed files when its window gets focus, and asks in a dialog when an open scene is newer on disk | doc | [source](https://github.com/godotengine/godot/blob/4.8-stable/editor/editor_node.cpp) `_scan_external_changes` |
| 27 | **A helper kept open packs the project settings it read when it started.** A new autoload, key or main scene in `project.godot` doesn't reach the game, and `check` calls code that uses the new autoload broken. A restarted helper has them all: new pack 3.5–4.8 s after the change | ran | |

### Which way Play shows the game: the numbers

| Way | Measured [ran] | Verdict |
|---|---|---|
| **Web export in the frame** | pack 16–130 ms, reload to first message 1.1–1.3 s on a real demo, 60 fps, three copies at once at 60 fps | **First and main way for GDScript, on every platform.** Everything the frame does today keeps working |
| **Native window** | restart ≈ 0.7–1.7 s, all renderers, C# | **For C# and games that must use Forward+ or Mobile.** All three platforms |
| **Pictures over the socket** | 720×1280: 2.2–2.7 ms to read, 4.3–7 ms to make a JPEG, 20 KB. 1080×1920: 7–13 ms and 11–14 ms. On a worker thread: 60 fps Compatibility, 46–52 fps Forward+ and Mobile. WebP is too slow (44–108 ms) | Later, only for C#. Needs a hidden window, and a minimised Compatibility window stopped drawing on Wayland |
| **Another program's window inside ours** | not measured; nothing on Wayland can do it [think] | No |

## 3. How games in this engine are made

| Kind | How Daichi knows | Support |
|---|---|---|
| GDScript, Compatibility renderer | `project.godot`, no `.csproj` | **First.** `view: page` |
| GDScript, Forward+ or Mobile renderer | `config/features` or `renderer/rendering_method` in `project.godot` | `view: page`, with a note that the look differs. User can switch to `view: window` |
| C# | a `.csproj` beside `project.godot`, or `"C#"` in `config/features` | Second. `view: window` |
| GDScript and C# mixed | same | As C# |
| GDExtension (C++, Rust add-ons) | `*.gdextension` files | `page` only when the add-on ships a web build, and with Godot's `web_dlink` template [think]. Else `window` |
| Game in a subfolder | `project.godot` found up to two folders down | Open that folder as the project |
| Made with addons (`addons/*`) | | Works; editor plugins also load in the helper |
| Godot 3 | `config_version=4` | Not supported, says so |
| Godot 4.0–4.6 | version in `config/features` | Not tried. The link needs `Logger` (4.5) and typed `ScriptBacktrace`; `autoload_prepend` and the debugger messages were only run on 4.8. Offer to open with a newer Godot |

Daichi reads the version from `config/features=PackedStringArray("4.8", …)`.

## 4. Play, piece by piece

### Who talks to whom

```
GDScript game, view: page
  daichi godot serve (one program, started by start_proc like Vite is)
   ├─ HTTP on $PORT: page, engine files, game.pck, /daichi/* link files, /daichi/events
   └─ keeps the helper (headless Godot editor) open, talks to it over a loopback WebSocket
  the page (client.godot.ts) ── today's /link WebSocket ── Daichi
   ├─ in-page pipe "ws://daichi.game/"  ── daichi_link.gd in the game (JSON)
   └─ in-page pipe "ws://daichi.debug/" ── Godot's own debugger (pause, step, speed)

C# game, view: window
  daichi godot run (one program) starts Godot, and restarts it for a clean start
   ├─ Godot's debugger connects to it on a loopback port (pause, step, speed, mute, break)
   └─ daichi_link.gd ── DAICHI_LINK ── Daichi, and ── DAICHI_RUNNER ── daichi godot run
```

The two pipes are the trick that makes the page way small. Godot thinks it opens two sockets. The page answers them itself, so
**today's web code is reused unchanged**: `Link`, `forwardProbes`, `forwardCapture`, `installCheck`. [ran]

### Start, ready and stop

Today: `start_proc` runs a command, ready means the port answers, Stop kills the process group.

Page: the same. `run.client` is `{ "cmd": "daichi godot serve", "port": 5190 }`. The order inside:

1. Find Godot (section 10). None: print one line saying how to get it, exit.
2. Write the link files to `.daichi/local/link/` (as `ensure_link` does for Vite).
3. Answer on `$PORT` at once with a page that says "Opening the project in Godot…", so Play leaves "Starting".
4. Start the helper. Ready after 1.5–4 s here [ran]; the first time Godot imports every picture and sound, which can take minutes in a big game.
5. On `GET /game.pck`: ask the helper for a pack if any file changed since the last one.
6. **`project.godot` changed: close the helper and start it again before the next pack** (fact 27). Without this the game keeps its old settings and nobody sees why.

Window: `run.client` is `{ "cmd": "daichi godot run", "view": "window" }`. For C# it runs `dotnet build` first (about 1 s after a change, 12 s the first time [ran]); when that fails it prints the errors and leaves the old game running.
No .NET SDK: it says so. Ready means `hello` arrived. Stop ends the runner's process group; Godot stopped in 0.04–0.18 s [ran].

The server listens on 127.0.0.1 only. `godot.wasm` goes out as `application/wasm` and may be cached; `game.pck` and `/daichi/*` go out with `no-store`.

What goes wrong: a helper killed in its first two seconds leaves the recovery file (fact 25), and Stop ends the whole process group at once, so nobody can tidy up then.
So `serve` writes a note `helper-started` beside the link files before it starts the helper, and removes it 2 s after `ready`. If the note is still there at its next start, it first deletes
`.recovery_mode_lock` in the game's user folder. The helper also quits by itself when its socket closes [ran].

### The picture

Page: Godot's canvas fills the page (`canvasResizePolicy: 2`). The game's own stretch settings decide what happens inside. Black bars
are the game's own (`window/stretch/aspect = "keep"`), not a fault. Colours, glow and 3D light can differ from Forward+: the
Game view says "Drawn with Godot's web renderer" once, in the engine's info, when the project asks for another.

### Input

Today the browser delivers it. Here too: mouse, keys, touch, and gamepads through the page [ran: mouse, keys, touch; think: gamepads].
- Keys need the canvas to have focus. `focusCanvas: true` does it on load [ran].
- Touch also arrives as mouse clicks (Godot's `emulate_mouse_from_touch`, on by default), so buttons work with a finger [ran].
- `DisplayServer.is_touchscreen_available()` is false when the browser has no touch [ran]. A game that shows its on-screen stick only then won't
  show it on a desktop frame.
- Text fields and mouse capture work like any Godot web game, after a click [think].

### Devices, turning, safe areas

A device is the frame's size, as today. Turning resized the running game correctly, high-density screens too [ran].
**Safe areas:** `DisplayServer.get_display_safe_area()` gives the whole window on web [ran] and can't be faked. So the game gets a small file of its
own, `safe_area.gd` (section 5). It reads the real phone, or what the link set with `Engine.set_meta("safe_insets", …)` from `safe {insets}` and `?safe=t,r,b,l`,
scaled into the game's units [ran in the page, not on a phone].

### Mute

Page: the `<webview>`'s own mute, unchanged. In a browser tab: `scene:debug_mute_audio [true]`, which leaves the game's own volume settings alone.
Window: the same debugger message.

### Pause, step, speed

`pause`/`play` → `scene:suspend_changed [true/false]`. `step` → `scene:next_frame []`. `timescale` → `scene:speed_changed [x]`.
What each way stops, measured [ran] (the two drawing rows by comparing pictures, in Compatibility and Forward+):

| | Daichi's pause (suspend) | Game's own `get_tree().paused` | `Engine.time_scale = 0` |
|---|---|---|---|
| `_process`, `_physics_process` | stop | stop, except nodes set to Always | **run on**, with delta 0 |
| Autoloads set to Always | stop | run on | run on |
| Tweens, AnimationPlayer, physics, `Timer` | stop | stop | stop |
| `create_timer()` | stop | runs on | stop |
| Sound, video | stop | stop on paused nodes | sound runs on |
| Particles (GPU and CPU) | stop | stop | stop |
| Shader `TIME` | stops | **runs on** | stops |
| `await get_tree().process_frame` loops | **run on** | run on | run on |
| `Time.get_ticks_msec()` | runs on | runs on | runs on |

So suspend is the right one, and it doesn't touch the game's own pause menu: a game that was paused by its menu is still paused after Daichi
lets go [ran]. A game that sets `paused` *while* Daichi holds it gets the error "Pause state cannot be modified while suspended" [ran].

- **Step** is one frame and one physics tick. Send one at a time: ten sent together became one [ran]. In the page, wait for the next `requestAnimationFrame` between them.
- **Speed** multiplies the game's own `Engine.time_scale`, which still reads as the game set it. 2× runs twice the physics ticks, so nothing jumps
  through walls [ran]. Don't set `Engine.time_scale` from the link: it overwrites the game's slow motion and makes steps bigger.
- Sound keeps its normal speed in slow motion. Same as today.
- The window title gets "(DEBUG)". Harmless.
- `status.paused` is kept by the page client; the game can't know it.

### Start over, and Scenarios on a fresh start

Page: exactly as today. The page reloads with `?scenario=<id>&inputs=…`. The client waits for the link's `hello`, runs the Scenario, then
`scenario-done`. 0.6–0.8 s [ran]. Autoloads, `static var`s and caches start clean because it is a new game.
Files in `user://` stay, like saves on a phone. A Scenario that needs a clean save deletes or writes it itself, then reloads the scene.

Window: `restart {scenario, inputs}` reaches the link, which passes it to `daichi godot run`. That ends Godot and starts it again with
`DAICHI_SCENARIO` and `DAICHI_INPUTS`. About 1 s, and the window closes and opens again [ran without the window in view].
`reload_current_scene()` is not a clean start: autoloads keep their values.

### Scenario files

Two files side by side, the JSON from the README's proposal and the code:

```
.daichi/scenarios/gameplay/buy.scenario.json   { "name": "Buy twice", "quickJump": true, "inputs": {…}, "chapters": {…}, "events": {…} }
.daichi/scenarios/gameplay/buy.scenario.gd     run(), chapter_<id>(), event_<id>()   (dashes in ids become underscores)
.daichi/scenarios/shared/start.gd              shortcuts, used with preload("../shared/start.gd")
```

```gdscript
extends RefCounted
const Start := preload("../shared/start.gd")

func run(game: SceneTree, daichi, inputs: Dictionary) -> void:
	daichi.step("start", "The shop", ["%d coins" % inputs.coins])
	var main = await Start.open(game, daichi, inputs.coins)
	daichi.step("do", "Buy twice")
	await daichi.tap(main.get_node("UI/Buy"))
	await daichi.tap(main.get_node("UI/Buy"))
	await daichi.until(func(): return Game.coins == inputs.coins + 20, "20 more coins", 3.0)

func chapter_second_tap(game: SceneTree, daichi, inputs: Dictionary) -> void: …
func event_gift(_game, inputs: Dictionary, _daichi) -> String: …
```

- `game` is the `SceneTree`. `game.current_scene` is the open scene, `game.root.get_node("Name")` an autoload. Autoloads can also be named directly (`Game.coins`).
- `change_scene_to_file()` takes until the next frame; `current_scene` is null meanwhile [ran]. Wait with `daichi.until`.
- **C# games use the same `.gd` files.** GDScript calls C# methods and properties by their C# names (`main.NewGame()`, `player.Speed = 250`) [ran]. Godot's C# project
  skips folders that start with a dot, so C# Scenario files would never be compiled in [ran]. One language for Scenarios, and none in the release.
- The files are read when the page loads. A changed or new one reloads the page, as Vite does today.

### How a Scenario fails or hangs

GDScript has no exceptions, so the link watches four things [ran, all four]:

| What happens | How we know | What Daichi gets |
|---|---|---|
| Error in the Scenario, or in game code it called | `Logger._log_error` with type Script, and the Scenario's file in the stack | `ok: false`, the message, file and line |
| C# exception in code it called | same call, plain type, but a "C#" stack starting in `ExceptionUtils.LogException` | same |
| A wait runs out (30 s, or the time given) | the toolkit | `ok: false`, "still waiting after 3 s for 20 more coins" |
| File missing, doesn't parse, no such chapter | `can_instantiate()`, `has_method()` | `ok: false`, says which |

On the page, a failed quick jump then reloads the page on that Scenario, as today (`forwardProbes`). Past 8 s too.
An endless loop freezes the page like any web game: Stop and start. In window mode the runner sends the debugger `break`, reads `get_stack_dump`, and
shows the function and line it hangs in [ran].

### Quick jump, chapters, a newer pick

Quick jump: `scenario {id, inputs}` to the running game. A chapter is `<id>.<chapter>`. Picking another before the first is done: the old run's next
wait never comes back, and it reports "another Scenario started" [ran]. A run with no `await` in it can't be stopped halfway; it ends within one frame.

### The toolkit

| Call | Here |
|---|---|
| `await daichi.until(check, what, seconds := 30)` | asks every frame, returns the first true value |
| `await daichi.frames(n)` | game frames; stand still while Daichi holds the game |
| `await daichi.settled()` | no tween that ends, no non-looping AnimationPlayer, for 3 frames. Particles and moving bodies don't count |
| `await daichi.happened("sound:gameover")` | since the run began. `sound:<file>`, `effect:<animation>`, `scene:<name>` are noticed without game code |
| `await daichi.tap(node)` or `tap(x, y)` | a touch in the middle of a Control, Node2D or Node3D, in window pixels. Hit a Button, an Area2D and an Area3D, under stretch and black bars |
| `await daichi.press("jump", frames := 1)` | an Input Map action, or a key by Godot's name (`"Space"`, `"Left"`) |
| `daichi.step(kind, label, details)` | notes for the trace |

All [ran], native, headless and page. Two traps found by running them:
- A press shorter than one physics tick is never seen by `is_action_just_pressed` in `_physics_process`. The toolkit holds for a whole tick.
- After a tap, the button keeps focus, so `press("Space")` also presses that button. That is Godot, not a bug.

Seconds, not milliseconds, because everything in Godot is in seconds.

### Actions and Events

Same pair of files: `.daichi/actions/<group>/<id>.action.json` and `.action.gd` with `run(game, inputs, daichi)`. What it returns shows under the button.
An Event is `event_<key>` in the Scenario's file, called with `(game, inputs, daichi)`. Errors come back as text [ran]. One that takes 10 s works; Daichi waits 30 s.
`needsGame: false` with a `.gd` file: `godot --headless --path . -s` a small runner that calls `run(inputs, root)` (Godot starts in 0.2 s that way [ran]; the runner is not written).
A `.action.ts` with `needsGame = false` keeps running in Node, unchanged.

### Configs

`<id>.tuning.json` files work as they are. Listing, editing, saving, drafts and presets are in Rust already.
The game reads them through `config.gd`, a 16-line file of its own (section 5): `Config.of("player").run.speed`.

- **Live:** `patch {file, ops}` and `reload {files}` change the same Dictionary in place. Nested Dictionaries the game kept are the same objects too. Lists grow and shrink in place. Works while held [ran].
- **The agent saves the file:** `serve` sees it, and the page gives the whole new file to the game as `reload`. The page itself doesn't reload. `serve` tells the page over `/daichi/events`; for any other changed file it says "reload the page".
- **Copied at boot:** `Config.on_change("player", rebuild)` runs after a change [ran].
- **Reset and Undo:** Daichi sends the old values the same way.
- **The trap** is fact 16. An agent that writes `const PLAYER := preload("res://…tuning.json")` gets a game whose sliders do nothing, without an error. `Config.of()` can't be frozen, so the guide says to use it.
- **Whole numbers** arrive as floats. `var hp: int = Config.of("player").maxHp` is fine; `match` and Dictionary keys need `int()`.
- `.json` files are in the release by default [ran]. A game whose preset exports only chosen scenes must add `*.tuning.json` to its filter.
- Resources (`.tres`) are Godot's own way to keep numbers. They stay the game's; the Configs tab lists tuning files only.

### Watches

Godot has them: `Performance.add_custom_monitor("player/speed", func(): return velocity.length())`. The link reads them four times a second and sends `watch` when one changed [ran].
They also show in Godot's own debugger, and do nothing in a release unless read.

### Moments

Godot games don't have Daichi's feel files, so `can` has no `moment` and the button is hidden. A Scenario that plays the moment does the same job. The trace
shows its steps. Animations and sounds that played are in `happened`.

### Console, errors, speed numbers

Page: the browser console, caught as today, plus full stacks from `Logger`. Godot prints an error as four console lines and the link sends it whole, so the page client passes
Godot's own error printing (`onPrintError`) to the untouched `console.error`; otherwise each error shows twice. With it, once [ran].
Window: everything comes from `Logger`. At most 400 lines a frame.
`perf`: frames a second, ms, draw calls, memory from `Performance` [ran].

### Pictures and clips

Page: `capture` asks the link for the next drawn frame (`RenderingServer.frame_post_draw`) as PNG [ran]. `record` is today's recorder on Godot's canvas; it needs a hook after each frame (the page wraps
`requestAnimationFrame`) and the sound (it also connects whatever reaches the speakers to a stream). A clip with picture and sound came out [ran]. Here it used the
fallback recorder; the WebCodecs one is not tried with Godot.
Window: `capture` works. No `record` at first.

### Frame by frame, and the play check

Page: **`daichi show` and the play check work unchanged** once the page has `__daichiCheck` (`installCheck`, unchanged) [ran].
- They open `?daichiCheck=1` with no `daichi=` in it, so the page must add the link for that too.
- Two runs of the same Scenario gave the same pictures, byte for byte.
- Without a graphics card, a 3D demo took 0.2 s a frame; 2D was instant [ran].

Window (C#): no pictures without a window. The check runs `godot --headless`, which plays the Scenario's logic, taps included, and starts in 0.2 s [ran for GDScript].

### Old and new, side by side

Page: as today. Two copies, the same take, the same seed. `seed` reaches Godot's `seed()`. Input replays to the same result [ran].
Differs from today: a game with its own `RandomNumberGenerator` that calls `randomize()` isn't seeded. The guide says to use `randf()` and friends, or `rng.seed = randi()`.
Window: not at first.

### Reconnecting

Page: `Link` does it, unchanged. The pipes never drop.
Window: the link retries after 0.25 s, doubling to 5 s, and keeps 500 messages. Daichi's own programs end with it (`stop_all`, and `reap_ended` for a crashed Daichi),
so a game doesn't outlive the daemon.

### Several copies at once

Page: three copies in one Chrome ran at 60 fps each, up after 3.7 s [ran].
Window: one copy.

### How the agent runs and sees the game

| It wants to | It runs |
|---|---|
| know if the scripts are right | `daichi godot check`: every script and scene, with file and line, 3–100 ms while the game's program runs [ran] |
| see a moment | `daichi show scenario:buy --from 0 --to 2` as today |
| test without pictures | `daichi godot run --headless --scenario buy`: says ok or why not, ends with code 1 on failure |
| read the console | `daichi run logs client` for the program, Play's Console for the game |

Never `godot --path .` on its own: that opens a window on the user's screen. And its exit code is always 0 (fact 23).

## 5. The add-on

| File in Daichi | Goes to | What it is |
|---|---|---|
| `runtime/src/godot/daichi_link.gd` | `.daichi/local/link/`, and `/daichi/` inside the page's Godot | the link: socket, Scenarios, toolkit, configs, errors (about 380 lines, written and run) |
| `runtime/src/godot/daichi_scene.gd` | same | Scene view: opens one scene with its scripts off (about 115 lines, written and run) |
| `runtime/src/godot/start.gd` | `.daichi/local/link/` | native start script |
| `runtime/src/godot/helper.gd` | `.daichi/local/link/` | runs in the headless editor |
| `runtime/src/godot/empty.tscn` | page only | an empty scene for Scene view: `[gd_scene format=3]` and one `Node` |
| `runtime/src/link/client.godot.ts` | built into `crates/engine/src/godot-page.js` | the page's side |
| `runtime/src/godot/config.gd`, `safe_area.gd` | **the game's own source**, by `daichi content add` | the only two files the game ships. No Daichi in them |

The link files are rewritten when Daichi is newer (the `STAMP` file, as `ensure_link` does). Nothing in `project.godot` changes. The add-on is never in `addons/`.

**How it stays out of a release, and the proof.** Godot skips folders that start with a dot, so `.daichi/` is never exported. The page's files and `override.cfg` exist only in
the dev page's memory. We made a real release build of a game with the link, Scenarios and Scene view files in place and searched all nine files for "daichi": none [ran]. It ran in Chrome [ran].

### The page (hard parts; this ran)

```ts
// --- sockets the engine opens that never leave the page -----------------------------------------
class Pipe {
  readyState = 0; OPEN = 1; CLOSING = 2; protocol = ""; bufferedAmount = 0; binaryType = "arraybuffer";
  onopen: any; onmessage: any; onclose: any; onerror: any;
  out: any[] = [];
  constructor(readonly url: string, readonly got: (data: any, pipe: Pipe) => void, readonly opened?: (p: Pipe) => void) {
    setTimeout(() => { this.readyState = 1; this.onopen?.({}); this.opened?.(this); for (const m of this.out.splice(0)) this.onmessage?.({ data: m }); });
  }
  send(data: any) { this.got(data, this); }
  push(data: any) { if (this.readyState === 1 && this.onmessage) this.onmessage({ data }); else this.out.push(data); }
  close() { this.readyState = 3; this.onclose?.({ code: 1000, reason: "", wasClean: true }); }
}
const RealSocket = window.WebSocket;
let game: Pipe | undefined, dbg: Pipe | undefined;
w.WebSocket = new Proxy(RealSocket, { construct(t, a) {
  if (a[0] === "ws://daichi.game/") return (game = new Pipe(a[0], fromGame));
  if (a[0] === "ws://daichi.debug/") return (dbg = new Pipe(a[0], fromDebugger));
  return new (t as any)(...a);
} });
// --- Godot's debugger messages: [name, thread, args] as an encoded Array -------------------------
function encode(v: any): number[] {
  const u = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  if (typeof v === "boolean") return [...u(1), ...u(v ? 1 : 0)];
  if (typeof v === "number") { if (Number.isInteger(v)) return [...u(2), ...u(v)]; const b = new Uint8Array(new Float64Array([v]).buffer); return [...u(3 | (1 << 16)), ...b]; }
  if (typeof v === "string") { const b = [...new TextEncoder().encode(v)]; const pad = (4 - (b.length % 4)) % 4; return [...u(4), ...u(b.length), ...b, ...Array(pad).fill(0)]; }
  if (Array.isArray(v)) return [...u(28), ...u(v.length), ...v.flatMap(encode)];
  throw new Error("encode");
}
const debug = (name: string, ...args: any[]) => dbg?.push(new Uint8Array(encode([name, 1, args])).buffer);
function fromDebugger(_d: any) { /* output and errors come through the console */ }
// --- frames: what the engine draws is still there right after its callback -----------------------
const printError = console.error.bind(console); // before captureConsole wraps it
const raf = window.requestAnimationFrame.bind(window);
const drawn = new Set<() => void>();
window.requestAnimationFrame = (cb) => raf((t) => { cb(t); for (const f of drawn) f(); });

// --- sound: whatever reaches the speakers also reaches a clip -----------------------------------
let sound: MediaStreamAudioDestinationNode | undefined;
const connect = AudioNode.prototype.connect as any;
(AudioNode.prototype as any).connect = function (this: AudioNode, to: any, ...a: any[]) {
  if (to instanceof AudioDestinationNode) { sound ??= (this.context as AudioContext).createMediaStreamDestination(); connect.call(this, sound); }
  return connect.call(this, to, ...a);
};
```

Then, with today's functions from `core/` and `link/check.ts`:

```ts
const link = mode.link ? new Link(mode.link) : undefined;
const probes = new Probes(true);
const waiting = new Map<number, (m: any) => void>(); let n = 0;
const toGame = (m: any) => game?.push(JSON.stringify(m));
const ask = (m: any) => new Promise<any>((r) => { const id = ++n; waiting.set(id, r); toGame({ ...m, n: id }); });
const safe = (insets: number[]) => toGame({ type: "safe", insets: insets.map((v) => v * devicePixelRatio) }); // CSS px to canvas px
let paused = false; let status: any = { layouts: [] };
const sendStatus = () => link?.send({ type: "status", ...status, paused });
let booted: () => void; const boot = new Promise<void>((r) => (booted = r));
function runScenario(id: string, inputs: any) {
  const t = trace.begin(id);
  return ask({ type: "scenario", id, inputs: inputs ?? {} }).then((r) => {
    setTimeout(() => trace.end(t), 1500);
    if (!r.ok && !r.superseded) throw new Error(r.message);
  });
}
let opened: (ok: boolean) => void; const ready = new Promise<boolean>((r) => (opened = r));
function fromGame(data: string) {
  const m = JSON.parse(data);
  if (m.n && waiting.has(m.n)) { waiting.get(m.n)!(m); waiting.delete(m.n); return; }
  switch (m.type) {
    case "hello": booted(); if (mode.safe) safe(mode.safe);
      for (const s of m.scenarios) probes.scenario(s.id, { name: s.name }, (i) => runScenario(s.id, i));
      for (const a of m.actions) probes.action(a, async (inputs) => { const r = await ask({ type: "action", id: a, inputs }); if (!r.ok) throw new Error(r.message); return r.message ?? undefined; });
      link?.send({ type: "hello", engine: "godot", version: m.version, mode: "game" });
      if (mode.scenario) runScenario(mode.scenario, mode.inputs).then(() => opened(true), (e) => { console.error(String(e)); opened(false); }); else opened(true);
      sendStatus(); return;
    case "step": trace.step(m.kind, m.label, m.details); return;
    case "happened": happened.note(m.what); if (m.what.startsWith("moment:")) trace.moment(m.what.slice(7)); return;
    case "status": status = { ...m }; delete status.type; sendStatus(); return;
    default: link?.send(m);
  }
}
if (on) installCheck(probes, (id) => probes.scenarioList().some((s) => s.id === id) ? runScenario(id, undefined) : undefined, (done) => void boot.then(done), (seed) => toGame({ type: "seed", seed }));
if (link) {
  captureConsole(link);
  forwardProbes(link, probes, (seed) => toGame({ type: "seed", seed }), (id) => void shot().then((png) => png && link.send({ type: "scenario-shot", id, png })), ready);
  const shot = () => ask({ type: "picture" }).then((r) => r.png as string | undefined);
  forwardCapture(link, { canvas: () => document.querySelector("canvas") ?? undefined, snapshot: shot, audio: () => sound?.stream, onFrame: (cb) => { drawn.add(cb); return () => drawn.delete(cb); } } as any);
  link.on("pause", () => { paused = true; debug("scene:suspend_changed", true); sendStatus(); });
  link.on("play", () => { paused = false; debug("scene:suspend_changed", false); sendStatus(); });
  link.on("step", () => debug("scene:next_frame"));
  link.on("timescale", (m) => debug("scene:speed_changed", m.scale));
  link.on("safe", (m) => safe(m.insets));
  for (const t of ["patch", "reload", "restart-scene", "moment", "select", "pick", "set", "open"] as any[]) link.on(t, toGame);
}
```

```ts
// start the unmodified export; `on` = there is a `daichi=` mode or `daichiCheck=1`
const engine = new Engine({
  args: on ? ["--remote-debug", "ws://daichi.debug/", "--ignore-error-breaks"] : [],
  canvasResizePolicy: 2, executable: "godot", focusCanvas: true, onPrintError: printError,
  gdextensionLibs: [], fileSizes: {},
});
await engine.init("godot");
if (on) {
  for (const f of files) engine.copyToFS(`/daichi/${f}`, await get(`/daichi/${f}`));
  engine.copyToFS("/override.cfg", new TextEncoder().encode(
    '[autoload_prepend]\nDaichiLink="*/daichi/daichi_link.gd"\n' +
    (scene ? '[application]\nrun/main_scene="/daichi/empty.tscn"\n' : "")));
}
await engine.startGame({ mainPack: "game.pck" });
```

Order that matters: the `WebSocket` proxy, the `requestAnimationFrame` wrap and the `AudioNode.connect` wrap are set before `Engine` runs. `copyToFS` comes after `init` and before `startGame`.
A game that sets `application/config/disable_project_settings_override` ignores `override.cfg`: the game then plays unlinked, and the page says so when no `hello` came 10 s after `startGame`.

### The link (hard parts; this ran)

```gdscript
func _init() -> void:
	name = "DaichiLink"
	process_mode = Node.PROCESS_MODE_ALWAYS
	process_priority = -1000000
	log.link = self
	OS.add_logger(log)
	# DAICHI_SCENE set (window.DAICHI_SCENE in the page): add daichi_scene.gd as a child

func _process(_delta: float) -> void:
	var now := Time.get_ticks_msec()
	var dt := minf((now - last_tick) / 1000.0, 0.1)
	last_tick = now
	frames += 1
	frame.emit(dt)
	for p in sounds:
		var at: float = p.get_playback_position() if p.playing else -1.0
		if at >= 0.0 and (sounds[p] < 0.0 or at < sounds[p] - 0.05): note("sound:" + (p.stream.resource_path.get_file().get_basename() if p.stream else str(p.name)))
		sounds[p] = at

func _meet(n: Node) -> void:
	if n is AudioStreamPlayer or n is AudioStreamPlayer2D or n is AudioStreamPlayer3D:
		sounds[n] = -1.0
		n.tree_exiting.connect(func(): sounds.erase(n), CONNECT_ONE_SHOT)
	elif n is AnimationPlayer and not n.animation_started.is_connected(_played): n.animation_started.connect(_played)
func _played(anim: StringName) -> void: note("effect:" + anim)
func note(what: String) -> void:
	say({"type": "happened", "what": what})
	if kit: kit.seen.append(what)

## A node's middle in window pixels, where input events live.
func point(target) -> Vector2:
	var root := get_tree().root
	if target is Control: return root.get_final_transform() * (target.get_global_transform_with_canvas() * (target.size / 2.0))
	if target is Node2D: return root.get_final_transform() * target.get_global_transform_with_canvas().origin
	if target is Node3D: return root.get_final_transform() * target.get_viewport().get_camera_3d().unproject_position(target.global_position)
	return target
```

`_ready` lists the Scenario and Action files, opens the socket, connects `node_added` to `_meet` and calls it for the nodes already there, and connects **`process_frame`** to `_poll`.
`_poll` polls the socket, says `hello` once per connection with the lists of Scenarios and Actions, hands each message to `_on`, then reports the scene, watches and speed. Watches are
`Performance.get_custom_monitor_names()` and `get_custom_monitor(name)`. Buffers are 32 MB both ways, because a picture is one message.

Running a Scenario, and knowing that it failed:

```gdscript
func run_scenario(id: String, inputs: Dictionary) -> Dictionary:
	if kit: kit.stop()
	var file := id.get_slice(".", 0)
	var chapter := id.substr(file.length() + 1)
	if not files.has(file): return {"ok": false, "message": "No Scenario \"%s\" in the game." % id}
	var meta := _meta(files[file])
	var o = _load(files[file])
	var method := "chapter_" + chapter.replace("-", "_") if chapter else "run"
	if o == null or not o.has_method(method): return {"ok": false, "message": "%s has no %s(), or doesn't parse." % [files[file], method]}
	kit = Kit.new(self, files[file])
	return await _go(kit, o, method, [get_tree(), kit, _defaults(meta.get("inputs", {}), inputs)])

## Runs one call and waits until it ends, fails (an error in its file, a wait that ran out) or is replaced.
func _go(k: Kit, o: Object, method: String, args: Array) -> Dictionary:
	log.watching.append(k)
	var call := func():
		var v = await o.callv(method, args)
		k.end({"ok": true} if v == null else {"ok": true, "message": str(v)})
	call.call()
	if k.result.is_empty(): await k.over
	log.watching.erase(k)
	log.flush()
	return k.result

func _load(path: String) -> Object:
	var s = ResourceLoader.load(path, "GDScript", ResourceLoader.CACHE_MODE_REPLACE)
	return s.new() if s is GDScript and s.can_instantiate() else null

class Kit extends RefCounted:
	signal over
	signal _never
	var link: Node
	var path: String
	var result := {}
	var seen: Array[String] = []
	var broke := "" ## the first script error with this file in its stack; GDScript itself just goes on

	func _init(l: Node, p: String) -> void: link = l; path = p
	func end(r: Dictionary) -> void:
		if not result.is_empty(): return
		result = {"ok": false, "message": broke} if broke else r
		over.emit()
	func fail(why: String) -> void: end({"ok": false, "message": why})
	func stop() -> void: end({"ok": false, "superseded": true, "message": "another Scenario started"})

	## Waits for a drawn frame; a run that failed or was replaced never comes back from here.
	func _next() -> float:
		var dt: float = await link.frame
		if not result.is_empty(): await _never
		return dt
	func frames(n := 1) -> void:
		for i in n: await _next()
	func until(check: Callable, what := "", timeout := 30.0) -> Variant:
		var left := timeout
		while true:
			var v = check.call()
			if v: return v
			left -= await _next()
			if left <= 0.0:
				fail("still waiting after %s s for %s" % [timeout, what if what else "a check"])
				await _never
		return null
	func settled(timeout := 30.0) -> void:
		var still := [0]
		await until(func(): still[0] = 0 if _busy() else still[0] + 1; return still[0] >= 3, "the game to stop moving", timeout)
	## Waits until something has happened since this run began: "sound:jump", "effect:open", "scene:main".
	func happened(what: String, timeout := 30.0) -> void: await until(func(): return what in seen, what, timeout)
	func _busy() -> bool:
		var tree := link.get_tree()
		if tree.current_scene == null: return true
		for t in tree.get_processed_tweens(): if t.is_valid() and t.is_running() and t.get_loops_left() != -1: return true
		for a: AnimationPlayer in tree.root.find_children("*", "AnimationPlayer", true, false):
			if a.is_playing() and a.get_animation(a.current_animation).loop_mode == Animation.LOOP_NONE: return true
		return false
	func tap(target, y = null) -> void:
		var at: Vector2 = Vector2(target, y) if y != null else link.point(target)
		var tick := Engine.get_physics_frames()
		await _touch(at, true)
		await _ticked(tick)
		await _touch(at, false)
	## A press shorter than one physics tick is never seen by code that polls in _physics_process.
	func _ticked(since: int) -> void: while Engine.get_physics_frames() < since + 2: await _next()
	func _touch(at: Vector2, down: bool) -> void:
		var e := InputEventScreenTouch.new()
		e.position = at
		e.pressed = down
		Input.parse_input_event(e)
		await _next()
	func press(key: String, held := 1) -> void: ## an action of the input map ("jump"), or a key ("Space")
		var tick := Engine.get_physics_frames()
		_key(key, true)
		await frames(held)
		await _ticked(tick)
		_key(key, false)
		await _next()
	func _key(key: String, down: bool) -> void:
		if InputMap.has_action(key):
			var a := InputEventAction.new()
			a.action = key
			a.pressed = down
			Input.parse_input_event(a)
			return
		var e := InputEventKey.new()
		e.keycode = OS.find_keycode_from_string(key)
		e.physical_keycode = e.keycode
		e.pressed = down
		Input.parse_input_event(e)
	func step(kind: String, label: String, details := []) -> void: link.say({"type": "step", "kind": kind, "label": label, "details": details})

class Log extends Logger:
	var link: Node
	var lock := Mutex.new()
	var lines: Array[Dictionary] = []
	var watching: Array[Kit] = []

	func _log_message(message: String, error: bool) -> void:
		if link.web: return # the page's console already has it
		_add({"type": "log", "level": "error" if error else "log", "message": message.strip_edges(false)})

	func _log_error(function: String, file: String, line: int, code: String, rationale: String, _notify: bool, kind: int, traces: Array[ScriptBacktrace]) -> void:
		var text := rationale if rationale else code
		var stack := ""
		# A C# exception comes as a plain error; its C# trace starts in ExceptionUtils.LogException.
		var broke := kind == ERROR_TYPE_SCRIPT or traces.any(func(t): return t.get_language_name() == "C#" and not t.is_empty() and "LogException" in t.get_frame_function(0))
		for t in traces:
			if t.is_empty(): continue
			stack += t.format()
			if not broke: continue
			for i in t.get_frame_count():
				for k in watching: if t.get_frame_file(i) == k.path and not k.broke: k.broke = "%s (%s:%d)" % [text, k.path.get_file(), t.get_frame_line(i)]
		if not stack: stack = "%s (%s:%d)" % [function, file, line]
		if kind == ERROR_TYPE_WARNING: _add({"type": "log", "level": "warn", "message": text + "\n" + stack})
		else: _add({"type": "error", "message": text, "stack": stack})

	func _add(m: Dictionary) -> void:
		lock.lock()
		if lines.size() < 400: lines.append(m)
		lock.unlock()
	func flush() -> void:
		if lines.is_empty(): return
		lock.lock()
		var out := lines
		lines = []
		lock.unlock()
		for m in out: link.say(m)
```

Changing a config in place (`file` is Daichi's name for it, which starts with `/`):

```gdscript
# in _on(m), by m.type
		"patch":
			var r := _content(m.file)
			if r == null: return
			for op in m.ops: _apply(r.data, op)
			r.emit_changed()
		"reload":
			for f in m.files:
				var r := _content(f)
				if r == null or not m.files[f] is Dictionary: continue
				_fill(r.data, m.files[f])
				r.emit_changed()

func _content(file: String) -> JSON:
	var path := "res:/" + file # Daichi's name for one of the game's own files leads with "/"
	if not held.has(path) and ResourceLoader.exists(path): held[path] = load(path)
	return held.get(path) as JSON

func _apply(doc: Variant, op: Dictionary) -> void:
	var keys: PackedStringArray = op.path.substr(1).split("/")
	var last := keys[-1].replace("~1", "/").replace("~0", "~")
	for i in keys.size() - 1:
		var k := keys[i].replace("~1", "/").replace("~0", "~")
		doc = doc[int(k)] if doc is Array else doc[k]
	if op.op == "remove":
		if doc is Array: doc.remove_at(int(last))
		else: doc.erase(last)
	elif doc is Array:
		if op.op == "add": doc.insert(doc.size() if last == "-" else int(last), op.value)
		else: doc[int(last)] = _same(doc[int(last)], op.value)
	else: doc[last] = _same(doc.get(last), op.value)

func _same(old: Variant, new: Variant) -> Variant:
	if not (old is Dictionary and new is Dictionary or old is Array and new is Array): return new
	_fill(old, new)
	return old
func _fill(old: Variant, new: Variant) -> void:
	if old is Array:
		for i in new.size():
			if i < old.size(): old[i] = _same(old[i], new[i])
			else: old.append(new[i])
		old.resize(new.size())
		return
	for k in old.keys(): if not new.has(k): old.erase(k)
	for k in new: old[k] = _same(old.get(k), new[k])
```

Rules learnt by breaking it [ran]:
- Poll the socket from `SceneTree.process_frame`, not `_process`. Suspend stops `_process`.
- `frame.emit()` comes before anything else in `_process` that could fail; an error there hangs every Scenario.
- `some_dictionary.erase` is a key lookup in GDScript, not a function to connect. Use a lambda.
- The start script is compiled before autoloads exist, so it can't name one. Scenario files are loaded later and can.
- Hold on to a changed config file. If nobody holds it, Godot drops it and the next `load()` reads the old one from the pack.

### The native start script (this ran)

```gdscript
extends SceneTree
func _initialize() -> void:
	var link = load(get_script().resource_path.get_base_dir().path_join("daichi_link.gd")).new()
	root.add_child(link)
	root.move_child(link, 0) # its _ready runs before the game's autoloads'
	var scene = load(ProjectSettings.get_setting("application/run/main_scene")).instantiate()
	root.add_child(scene)
	current_scene = scene
```

`godot --path . -s res://.daichi/local/link/start.gd --remote-debug ws://127.0.0.1:<port>/ --ignore-error-breaks`. A game with its own `application/run/main_loop_type` can't start this way, because `-s`
replaces it. Rare; it says so.

The runner sends the debugger one binary WebSocket message per command, subprotocol `binary`. Five fixed byte strings are enough; no encoder in Rust. These worked:

| Command | Bytes (hex) |
|---|---|
| suspend on | `1c0000000300000004000000150000007363656e653a73757370656e645f6368616e6765640000000200010001000000000000001c000000010000000100000001000000` |
| suspend off | the same, last four bytes `00000000` |
| next frame | `1c0000000300000004000000100000007363656e653a6e6578745f6672616d650200010001000000000000001c00000000000000` |
| speed | `1c0000000300000004000000130000007363656e653a73706565645f6368616e676564000200010001000000000000001c0000000100000003000100` + the number as a little-endian 64-bit float |
| mute on | `1c0000000300000004000000160000007363656e653a64656275675f6d7574655f617564696f00000200010001000000000000001c000000010000000100000001000000` |

What the game sends back on that socket is read and dropped.

### The helper (this ran, whole file)

```gdscript
@tool
extends SceneTree
## Godot's own editor without a window, kept open by Daichi: packs, checks scripts, writes scenes.
## godot --headless --editor --path <game> --script <this file>   with DAICHI_HELPER=ws://127.0.0.1:<port>/helper
var ws := WebSocketPeer.new()
var errors: Array[String] = []
var log := Log.new()
var busy := true

func _initialize() -> void:
	OS.low_processor_usage_mode = true
	OS.low_processor_usage_mode_sleep_usec = 10000
	log.out = errors
	OS.add_logger(log)
	ws.connect_to_url(OS.get_environment("DAICHI_HELPER"))
	process_frame.connect(_tick)

func _tick() -> void:
	ws.poll()
	if ws.get_ready_state() == WebSocketPeer.STATE_CLOSED: quit(); return
	var fs := EditorInterface.get_resource_filesystem()
	if ws.get_ready_state() != WebSocketPeer.STATE_OPEN or fs == null or fs.is_scanning(): return
	if busy and not has_meta("up"):
		set_meta("up", true)
		busy = false
		ws.send_text('{"type":"ready"}')
	while not busy and ws.get_available_packet_count() > 0:
		var m: Dictionary = JSON.parse_string(ws.get_packet().get_string_from_utf8())
		busy = true
		errors.clear()
		var out = await call("do_" + m.do, m)
		ws.send_text(JSON.stringify({"n": m.n, "out": out, "errors": errors}))
		busy = false

func _scanned() -> void:
	var fs := EditorInterface.get_resource_filesystem()
	fs.scan() # new pictures are imported, new class_names learnt
	while fs.is_scanning(): await process_frame

func do_pack(m: Dictionary) -> int:
	await _scanned()
	var web = ClassDB.instantiate("EditorExportPlatformWeb")
	return web.export_pack(web.create_preset(), true, m.to) # a default preset, not a file in the game

func do_release(m: Dictionary) -> int:
	await _scanned()
	var web = ClassDB.instantiate("EditorExportPlatformWeb")
	var preset = web.create_preset()
	preset.set("custom_template/release", m.template)
	preset.set("variant/thread_support", false)
	return web.export_project(preset, false, m.to)

func do_check(_m: Dictionary) -> int:
	await _scanned()
	var files := _walk("res://")
	for f in files: ResourceLoader.load(f, "", ResourceLoader.CACHE_MODE_IGNORE)
	return files.size()

func do_set(m: Dictionary) -> String:
	var packed: PackedScene = ResourceLoader.load(m.file, "PackedScene", ResourceLoader.CACHE_MODE_IGNORE)
	if packed == null: return "can't read " + m.file
	var root := packed.instantiate(PackedScene.GEN_EDIT_STATE_MAIN)
	var node := root.get_node_or_null(NodePath(m.node))
	var why := ""
	if node == null: why = "no node " + m.node
	elif node != root and node.owner != root and not root.is_editable_instance(node.owner): why = "%s belongs to %s" % [m.node, node.owner.scene_file_path]
	else:
		node.set_indexed(NodePath(m.key), str_to_var(m.value))
		var out := PackedScene.new()
		var err := out.pack(root)
		if err == OK: err = ResourceSaver.save(out, m.file)
		if err: why = error_string(err)
	root.free()
	return why

func _walk(dir: String) -> Array[String]:
	var out: Array[String] = []
	for f in DirAccess.get_files_at(dir): if f.get_extension() in ["gd", "tscn"]: out.append(dir.path_join(f))
	for d in DirAccess.get_directories_at(dir): if not d.begins_with("."): out.append_array(_walk(dir.path_join(d)))
	return out

class Log extends Logger:
	var out: Array[String]
	func _log_error(_fn: String, file: String, line: int, code: String, why: String, _n: bool, kind: int, _t: Array[ScriptBacktrace]) -> void:
		if kind != ERROR_TYPE_WARNING: out.append("%s:%d %s" % [file, line, why if why else code])
```

Idle it uses 1 % of one core with `low_processor_usage_mode` (11 % without) and about 750 MB of memory [ran]. `daichi godot serve` closes it when no page asked for anything for 10 minutes and starts it again when needed.
The .NET editor can't make web packs, so the page way needs the standard Godot.

### The game's own two files (these ran)

```gdscript
class_name Config
## Reads this game's `<id>.tuning.json` files. Values are live: read them where you use them.
const DIR := "res://data/"
static var _files := {}

## The values of `<id>.tuning.json`: the same Dictionary all run.
static func of(id: String) -> Dictionary:
	return _file(id).data.values

## Calls `fn` after a value of that file changed (to redo what you copied at boot).
static func on_change(id: String, fn: Callable) -> void:
	_file(id).changed.connect(fn)

static func _file(id: String) -> JSON:
	if not _files.has(id): _files[id] = load(DIR + id + ".tuning.json")
	return _files[id]
```

```gdscript
class_name SafeArea
## The space notches and bars take, in the game's own units: x left, y top, z right, w bottom.
static func insets() -> Vector4:
	var root := (Engine.get_main_loop() as SceneTree).root
	var k := 1.0 / root.get_final_transform().get_scale().x
	if Engine.has_meta(&"safe_insets"): return Engine.get_meta(&"safe_insets") * k
	if not OS.has_feature("mobile"): return Vector4.ZERO
	var safe := DisplayServer.get_display_safe_area()
	var all := DisplayServer.screen_get_size()
	return Vector4(safe.position.x, safe.position.y, all.x - safe.end.x, all.y - safe.end.y) * k
```

`DIR` is where `daichi content add` put it. A tuning file elsewhere: `load(path).data.values`, kept in a `var`, never a `const`.

## 6. Scene view

The `.tscn` is the truth, and **Godot writes it, not Daichi**. The page shows the scene, the helper saves it.

**What a scene file is.** Text: `[ext_resource]`, `[sub_resource]`, then one `[node name=… type=… parent=… unique_id=…]` per node with only the properties that differ from the default.
The helper loads it as the editor does, sets the property, packs and saves. A scene Godot wrote changes by one line. A scene an agent typed by hand gets Godot's own tidy-up on the first save (ids, blank lines), once [ran].

| Level | Here |
|---|---|
| 1 See it | A second copy of the page, session `scene`, `?daichi=scene&scene=res://level/level.tscn`. Tree of a 270-node level in 27 ms, boxes in 16 ms, in the page [ran] |
| 2 Click and read | `pick {x, y}`: the smallest box under the point. Settings from `get_property_list()`: type, range and choices come with it (`hint`, `hint_string`) [ran] |
| 3 Change and save | shown at once with `node.set()`, written by the helper's `set` in 3–40 ms [ran] |
| 4 Drag, turn, size | same `set` with `position`, `rotation`, `scale`, `size`. Daichi's handles draw from `rects`. **Not tried** |
| 5 One scene alone | that is how it works from level 1 [ran] |

**Do first:** levels 1, 2, 3 and 5 together. Level 4 after.

How one scene opens without the game running:

```gdscript
## The game's autoloads exist (scripts name them) but must not run here.
func _enter_tree() -> void:
	get_tree().node_added.connect(func(n: Node): if n != link and n != self and n.get_parent() == get_tree().root and n.get_script(): _strip(n))

func _ready() -> void:
	get_tree().root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED # the whole panel, not the game's shape
	open.call_deferred(file)

func open(path: String) -> String:
	file = path
	var p = ResourceLoader.load(path, "PackedScene", ResourceLoader.CACHE_MODE_REPLACE)
	if p == null: return "can't open " + path
	if top: top.free()
	scripts.clear(); layers.clear()
	top = p.instantiate()
	_strip(top)
	get_tree().root.add_child(top)
	return ""

func _strip(n: Node) -> void:
	if n.get_script():
		var s: Script = n.get_script()
		var vars := {}
		for p in s.get_script_property_list(): if p.usage & PROPERTY_USAGE_EDITOR: vars[p.name] = {"info": p, "value": n.get(p.name)}
		scripts[n] = {"path": s.resource_path, "vars": vars}
		n.set_script(null)
	if n is AudioStreamPlayer or n is AudioStreamPlayer2D or n is AudioStreamPlayer3D: n.autoplay = false
	if n is AnimationPlayer: n.autoplay = ""
	if n is Camera2D: n.enabled = false
	if n is CanvasLayer: layers[n] = n.transform
	for c in n.get_children(true): _strip(c)

func look(at: Vector2, zoom: float) -> void:
	view = Transform2D(0, Vector2(zoom, zoom), 0, at)
	get_tree().root.canvas_transform = view
	for l in layers: l.transform = view * layers[l]
```

- Every script is taken off before any `_ready` runs, the autoloads' too. `_init` and `_enter_tree` of autoloads still run [doc]; `_init` of the scene's scripts too. Exported values are read first, so the inspector shows them.
- Panning and zooming: `root.canvas_transform`, and each CanvasLayer's transform with it. 3D gets its own Camera3D [think].
- `root.content_scale_mode = CONTENT_SCALE_MODE_DISABLED` uses the whole panel instead of the game's shape.
- What a scene builds in code (`_ready` that spawns things) doesn't show. That is the same in Godot's editor. For that, open a Scenario in Scene view: the running game, paused, with the same tree, boxes and settings, read only.
- Nodes inside another scene (`instance = …`) show as one node. Opening it opens that scene. The helper answers "belongs to res://player.tscn" if asked to change one [ran].

**Messages.** `tree`, `rects`, `select` as today; `source` is `{file, pointer}` with the node's path as the pointer. New, shared with every engine (section 13): `pick`, `open`, `set {file, node, key, value}`, and `props.fields`.

| Godot | `fields` type |
|---|---|
| int, float, with `PROPERTY_HINT_RANGE` | `int`, `number` with min, max, step |
| `PROPERTY_HINT_ENUM` | `choice` |
| bool, String, Color | `bool`, `text`, `color` |
| Vector2, Vector3, Vector4 | `vec2`, `vec3`, `vec4` |
| Resource | `asset` (its path) |
| the rest | `text`, read only |

Values travel as Godot text (`var_to_str` in the game, `str_to_var` in the helper), which is also how the file writes them.

**C# games:** no Scene view at first. The same script runs natively, but its picture is in a window. It needs `view: frames`.

**Undo.** `daichi godot serve` keeps the file's text from before each `set`. The daemon records it as a step (`Restored` in `crates/core/src/daemon/edits.rs` gets a text kind); undo writes the text back and reopens the scene.
One drag is one step: `set` goes to the game on every move and to the helper once, on release.

**The user's own Godot editor is open too.** It notices when its window gets focus, and asks to reload. Saving there overwrites Daichi's change, and the other way round. Two editors on one project ran side by side without trouble [ran, two helpers].

## 7. Everything an agent and a user can do

1. **New game in an empty folder.** The agent writes `project.godot`, a scene, a script. `daichi init` finds `project.godot`, sets `engine: godot` and `run.client`. Nothing plays until `project.godot` names a `run/main_scene`; the page says what is missing.
2. **Existing game.** Same. The first open imports everything and adds `.uid` and `.import` files beside the sources, exactly as opening it in Godot does [ran]. They belong in git.
3. **Languages and set-ups.** Section 3.
4. **User's editor open.** Section 6, last part.
5. **Godot missing, other version, two versions.** `daichi godot serve` looks for the version the project names: the setting, `PATH` (`godot`, `godot4`), the usual folders, Daichi's own copy. Missing: Play shows "This game needs Godot 4.8" and a button that fetches it. A 4.7 project opened by the 4.8 helper kept its `project.godot` as it was [ran], so a newer 4.x is fine for playing; saving scenes with it is the user's choice.
6. **First open.** The page shows "Opening the project in Godot…" with the helper's last line. No time limit on the page's side.
7. **Edits while it runs.** Tuning file: at once, in place. Script or scene: new pack and page reload, 1.1–1.3 s on a real demo [ran]. New picture: imported in the same step, 55 ms [ran]. Script swapping without a reload exists (`reload_scripts`) but new variables start empty and a typo empties the whole script [ran], so it isn't used. C#: rebuild in the background; the next start over uses it.
8. **Doesn't compile, crashes, hangs.** A broken script: the rest of the game runs, as in Godot; the error with file and line is in the Console and in `daichi run logs client`. The page must not reload in a circle: it reloads only when a file changes. Crash at boot: the page shows Godot's own error text. Hang: section 4, Scenarios.
9. **A scene or asset in view changes.** Game page reloads. Scene page opens the scene again and keeps the selection by node path. Not after its own save.
10. **Several agents, several games.** One `serve` and one helper per project. Changes are gathered for 150 ms before a pack. Several projects: 750 MB of helper each, closed when idle.
11. **The agent looks at the game itself.** Section 4, last part. In its own browser: the page's address with `?daichi=game`.
12. **Scenario, config or scene renamed or deleted.** Page reloads; an id that is gone answers "No Scenario …" [ran]. An open scene that is gone: the page says so and keeps the last picture.
13. **30 s load, picked early.** `hello` comes when the link starts, before the game's own loading screen ends. The Scenario waits with `until` up to 30 s; Daichi's 8 s only applies to quick jumps, then a fresh page.
14. **Engine object late or twice.** Can't happen: the link is part of the engine. A game that swaps `current_scene` often is fine: the link asks for it each time.
15. **Pick, pick another, pick the same.** Fresh pages each time; quick jumps replace each other [ran].
16. **Throws, hangs, missing id.** Section 4 [ran].
17. **State from a save, a server, luck.** The Scenario sets the autoload's values, writes the save, or calls `seed(1)`. A server: point the game's address setting at a fake one.
18. **Pause anywhere.** Suspend stops everything but the two things in the table. During loading in the page: works from the first frame.
19. **Own pause, time scale, fixed step.** All kept apart (section 4) [ran].
20. **Config read each frame, at boot, in a list, dragged at 60 a second.** In place, `on_change`, lists in place [ran]. The page passes each `patch` on; no batching needed.
21. **Drag while the agent edits the file.** Same as today: the daemon applies ops to the current file, and the file's new content is sent whole and filled in place.
22. **Slow, failing, scene-changing Action.** Up to 30 s; error text; `change_scene_to_file` is fine because the link is not in the scene.
23. **Several screens, turned, safe areas, high density.** Works, section 4.
24. **Touch, keys, gamepad, mouse capture, text, sound after a click.** As any web game. Sound starts after the first click unless the frame allows it.
25. **Hidden and back.** The browser stops the frames; the game stands still. Delta after coming back is capped by Godot's own frame limit for physics; `_process` can see one big delta [think].
26. **Daichi or the game restarts.** Section 4, Reconnecting.
27. **Pictures, clips, strips.** Page: all three. Window: pictures.
28. **Side by side.** Page only.
29. **Multiplayer, local server, login.** A second `run` entry for the server, as today. In a page Godot has WebSocket and WebRTC, **no ENet, TCP or UDP**: such a game needs `view: window`, one copy at a time.
30. **Release.** Section 8, Build. Proof in section 5.
31. **Daichi is gone.** The game has `config.gd`, `safe_area.gd`, its JSON files and a `.daichi` folder Godot ignores. It opens, runs and builds.

Only in Godot:

32. **`@tool` scripts and editor plugins** run in the helper, as they do in the user's editor. A plugin that opens a dialog waits for nobody there. If the helper doesn't get ready in 5 minutes, `serve` prints its last lines.
33. **`project.godot` changes** (autoloads, the Input Map, window size, main scene, plugins): the helper must restart first, then pack, 3.5–4.8 s [ran]. Several changes in a row: wait until the file is quiet for 1 s. A release always uses a freshly started helper.
34. **Encrypted packs, custom Godot builds:** the setting can point at any Godot 4.8 program; the template must match it.
35. **Threads** (`Thread`, `WorkerThreadPool`): the template without threads runs them on the main thread, so big loading jobs stutter in the page but not in a phone build. Godot's threaded template needs `Cross-Origin-*` headers on the page **and** on everything that frames it. Not at first.
36. **`user://` in the page** is the browser's storage for that port, with a folder per project name [think]. Another port means another, empty storage: a save made yesterday can be missing when Play got a different port today.

## 8. The other tabs

| Tab | What differs |
|---|---|
| **Animation and characters** | Making them doesn't change. In the game, first step: frames. `daichi anim` can already render frames; a new `daichi anim export <id> --godot` writes one sheet and a `SpriteFrames` `.tres` per character, for an `AnimatedSprite2D`. A living rig means porting the player (`runtime/src/core/rig/{player,pose,lag,draw,shipped}.ts`, about 110 KB: bones, meshes, dangles, follows, outfits, masks) to GDScript, drawing with `RenderingServer.canvas_item_add_triangle_array`. Speed in GDScript is unknown. Only if frames turn out not to be enough |
| **Feel** | Feel files need Daichi's player, which is web only. Agents build feel in Godot's way: tweens, AnimationPlayer, particles, shaders. The tab's list stays empty and says why |
| **UI** | Screens are `.tscn` files with Control nodes and a Theme. The UI tab's own screen files (`.screen.json`) aren't used. Mockups work as pictures. Scene view opens a screen like any scene |
| **Sound** | The files are the same. The game plays them with AudioStreamPlayer and buses. Sounds used show through `happened`, not through a sound list |
| **Assets** | Folder: where the game keeps them, often `res://assets`. `.import` files are Godot's and are hidden from the list. Slices from the kit become `StyleBoxTexture` by the agent |
| **Code** | `.gd` files show as text. The code index reads TypeScript and JavaScript only, so "where is this used" and hand edits of code values don't work. `.godot/` must be skipped |
| **Economy, Monetization, Live ops** | The JSON tables work with the same reader. Store plugins are Godot add-ons. A web wrapper's plugins don't apply |
| **Build and release** | Web: `do_release` in the helper makes the build folder [ran]; the web platform and its checks take it from there. A `.wasm` is 32 MB, about 9 MB zipped. Android and iOS: Godot's own export, which needs the Android SDK or a Mac with Xcode and the 1.3 GB templates; signing, devices and stores stay Daichi's. Wrapping the web build with Capacitor works in principle but is slower than Godot's own [think]. Desktop: Godot's own export |
| **Playable ads** | Not possible: networks cap them at a few MB in one file, and Godot's engine alone is over that |
| **Studio** | Clips and pictures from the page work [ran] |
| **Testing** | Scenarios, play check, `show`: work. A bot that plays by itself reads Phaser's objects: not for Godot |
| **Retention** | Needs the web runtime's counter. Not at first |
| **Releases** | Plans, tasks and boards don't change. The build step uses this builder |

## 9. What the agent is told

The `daichi-engine` skill for a Godot game. Ready to use.

```markdown
---
name: daichi-engine
description: How this Godot 4 game is built, run, looked at and tuned with Daichi. Read before writing code, scenes, Scenarios, Actions or tuning files.
---

# This game is made with Godot 4

Build it the way Godot games are built: scenes (`.tscn`), scripts (`.gd`), signals, autoloads, Themes, tweens and AnimationPlayer.
Daichi shows it, tunes it and starts it at any moment. Nothing of Daichi's goes into the game except two small files that are
the game's own: `config.gd` and `safe_area.gd`.

## Never open a window

The user is working on this computer. Don't run `godot --path .` and don't open the editor. Use:

- `daichi run list`, `daichi run logs client`, `daichi run restart client`: the program that shows the game in Play.
- `daichi godot check`: every script and scene, with file and line. Run it after a change. (`godot --check-only` calls good files that
  use autoloads broken, and `godot` ends with code 0 even when scripts failed.)
- `daichi godot run --headless --scenario <id>`: plays a Scenario without pictures and says ok, or why not.
- `daichi show scenario:<id> --from 0 --to 2`: pictures of it. Look at them.

A saved script or scene shows in Play by itself in a second or two: the game starts again. After a change to `project.godot` it takes about five. A saved tuning file changes the running game in place.

## Files

- `project.godot`: settings, autoloads, the Input Map. Text; edit it with care.
- Scenes are text too. In a new `.tscn` you may leave out `uid`, `unique_id` and `load_steps`; Godot adds them on its first save.
- Keep the `.uid` and `.import` files Godot writes beside sources in git. Never commit `.godot/`.
- The Game view uses Godot's web renderer (Compatibility). Glow, reflections and light can look plainer than in Forward+. A game that will be on phones or
  the web should use Compatibility from the start: `renderer/rendering_method="gl_compatibility"`.
- In the Game view there is no ENet, TCP or UDP, only WebSocket and WebRTC, and no real threads.

## Numbers

Numbers a player would feel go in `<id>.tuning.json` (the `daichi-config` skill). Read them where you use them:

    velocity.x = direction * Config.of("player").run.speed
    Config.on_change("player", rebuild_pool)   # only for what you copied at boot

- **Never `const X := preload("….tuning.json")`.** Godot bakes the numbers in and the user's sliders do nothing. The same is true for `const` with a `.tres`.
- JSON numbers are floats. Use `int(…)` for `match`, for Dictionary keys and when you print them.
- `func _ready(): speed = Config.of("player").run.speed` copies the number: sliders won't move it.

## Scenarios

A Scenario starts the real game at one moment. Two files side by side in `.daichi/scenarios/<group>/`, also in a C# game:

    boss.scenario.json   { "name": "Boss fight", "inputs": { "hp": { "type": "number", "label": "Health", "default": 100 } },
                           "chapters": { "final-slam": { "name": "The final slam" } }, "events": { "loot": { "name": "Drop loot" } } }
    boss.scenario.gd     extends RefCounted
                         func run(game: SceneTree, daichi, inputs: Dictionary) -> void:
                         	Game.hero_hp = int(inputs.hp)
                         	game.change_scene_to_file("res://levels/boss.tscn")
                         	await daichi.until(func(): return game.current_scene, "the boss level")
                         func chapter_final_slam(game, daichi, inputs) -> void: …
                         func event_loot(game, inputs, daichi) -> String: …

- `game` is the SceneTree: `game.current_scene`, `game.root.get_node("…")`, `game.get_nodes_in_group("…")`. Autoloads by name.
- After `change_scene_to_file` the scene is there one frame later. Always wait with `daichi.until`.
- `await daichi.until(check, what, seconds)`, `frames(n)`, `settled()`, `happened("sound:hit")`, `tap(node)`, `press("jump")`, `press("Space")`; `daichi.step("do", "Hit the boss")`.
  Never `await get_tree().create_timer()`: it isn't stopped when another Scenario starts.
- Put `await` before every one of them, and before your own functions that use them.
- `tap` leaves the button focused; `press("Space")` right after presses it again.
- Set state through the game's own functions. The run ends, and the player goes on from there.
- Shared shortcuts: any other `.gd` in that folder, `preload("../shared/start.gd")`.

Actions: `.daichi/actions/<group>/<id>.action.json` and `.action.gd` with `func run(game, inputs, daichi) -> String`.

## Things that go wrong in Godot

- GDScript doesn't stop at an error: the function gives back null and the caller goes on. Read the first error, not the last.
- `await get_tree().process_frame` in a loop fails when the scene changes: the node has left the tree. Use `_process`, or check `is_inside_tree()`.
- A tween made with `get_tree().create_tween()` outlives the scene. `create_tween()` on a node ends with it.
- A pause menu needs `process_mode = PROCESS_MODE_ALWAYS`, and `create_timer(t)` runs through a pause unless you pass `false`.
- Use `randf()`, `randi()`, `randf_range()`. A `RandomNumberGenerator` with `randomize()` makes old-and-new side by side differ.
- Notches: `SafeArea.insets()` (x left, y top, z right, w bottom), not `DisplayServer.get_display_safe_area()`.
- Live numbers beside the knobs: `Performance.add_custom_monitor("player/speed", func(): return velocity.length())`. Remove it when the node goes.
- Two people can have a scene open. If the user has Godot open, it asks them to reload after you change a scene.

## C#

The game plays in its own window, not in the Game view. `dotnet build` finds errors. Scenarios and Actions stay `.gd`: call C# by its own names
(`main.NewGame()`, `player.Speed = 250`). Put `[Export]` on what the user should see in the inspector.
```

## 10. Changes in Daichi, file by file

New files:

| File | What |
|---|---|
| `runtime/src/godot/*` | the seven files of section 5 |
| `runtime/src/link/client.godot.ts` | the page client. Imports from `core/{link,capture,config,take,trace}.ts` and `link/check.ts`; changes none of them |
| `crates/engine/src/godot-page.js` | built by `runtime/scripts/build-lint.ts`, one more bundle there |
| `crates/engine/src/engines/godot.rs` | the pack (README, part 7): detect, defaults, skill, content files. Also: read `project.godot`, find or fetch Godot and the web template, write the link files |
| `crates/core/src/godot.rs` | `serve` (HTTP with `axum`, file watching with `notify-debouncer-full`, both already in this crate; the helper) and `run` (starts Godot, holds the debugger socket, restarts) |
| `crates/cli/src/godot.rs` | `daichi godot serve`, `run`, `check`, `install`, one line in `enum Command` (`crates/cli/src/main.rs`) |
| `crates/build/src/builder/godot.rs` | `Builder`: `platforms` web first; `steps` one step through the helper; `output` `build/web` |
| `sections/engines/godot.md` | section 9 |

Changed files:

| File | What | Why Phaser can't be affected |
|---|---|---|
| `crates/project/src/config.rs` | `Engine::Godot`, its label | a new value; `phaser` and `three` read the same |
| `crates/project/src/init.rs` | `detect_engine`: only when `package.json` lists neither engine, look for `project.godot`. `init`: run command and port for it | asked last |
| `crates/core/src/daemon/procs.rs` | `linked_command`: for a Godot project return `DevCommand { cmd: "<this daichi> godot serve", bin, game_config: None }`. The port is then movable as for Vite. For `view: window`, set `DAICHI_LINK` with the device token | a branch on the engine before today's code |
| `crates/engine/src/scenarios.rs` | `play_check` calls `ensure_link` for every game that isn't on the runtime: skip it for Godot | same branch |
| `crates/engine/src/loader.rs` | `engine_of` and `files`: for Godot copy the two `.gd` files; no bundling | today's path when `package.json` names an engine |
| `crates/index/src/code.rs` | `scenario_id`, `action_id` also take `.json`; `scenario_meta`, `action_meta` read JSON when the file is JSON | extension decides |
| `crates/index/src/scan.rs` | `classify`: `.scenario.json` in `SCENARIOS_DIR`; `SKIP_DIRS` gets `.godot` | names no Phaser game has |
| `crates/engine/src/actions.rs` | `list` uses `Lang::from_path(&path)?`, which drops JSON: read the meta first. `run`: a `.gd` goes to Godot | extension decides |
| `crates/engine/src/skills.rs` | `all`: add the pack's `daichi-engine` skill | only when a pack has one |
| `crates/build/src/builder.rs` | one line in `all()`, after the web builder | `for_project` takes the first that detects; a game with `package.json` stays web |
| `crates/core/src/daemon/link.rs` | store `can`; pass `set` to the game's program; `props.fields` | shared part, additions |
| `crates/core/src/daemon/edits.rs` | an undo step that holds a file's text | a new kind beside `Json` and `Code` |
| `crates/engine/src/settings.rs` | `godot_path`, optional | default empty |
| `apps/web/src/app/Welcome.tsx` | the engine's name | |
| `apps/web/src/areas/play/*` | hide what `can` leaves out; the `window` card; inspector from `fields`; scene list from `.tscn` files | nothing sent means everything, as today |
| `sections/daichi-skill.md`, `sections/{test,content}-skill.md` | one line: "in a Godot game read `daichi-engine` for the file formats" | text |
| `CLAUDE.md`, `CONTRIBUTING.md` | the rule "never Unity, Godot or Cocos", when the owner says so | text |

**Fetching Godot.** Official release only: `https://github.com/godotengine/godot/releases/download/4.8-stable/Godot_v4.8-stable_<linux.x86_64 | macos.arm64 | win64.exe>.zip`, checked against `SHA512-SUMS.txt` of the
same release, into `<data dir>/godot/4.8/` (`data_dir`, `crates/core/src/config.rs`). The program is 139 MB unpacked. The web templates (`web_nothreads_debug.zip`, `web_nothreads_release.zip`) are read out of the 1.3 GB `.tpz` with range requests, 10 MB and 3 s [ran];
the archive's own checksum can't be checked that way, only the zip's CRC and HTTPS, so Daichi keeps the SHA-256 of these two files per Godot version in its source, like `crates/intake/src/tools.rs` does for its tools. MIT licence, nothing to accept.

## 11. Steps

Each is useful alone.

| # | Step | See that it works |
|---|---|---|
| 1 | **A Godot game in the Game view.** `Engine::Godot`, detection, `daichi godot serve` with the helper, the page without the link. `godot_path` setting only, no download | Open Godot's demo `2d/dodge_the_creeps`. Press Play: it plays in the frame, with sound. Change `speed` in `player.gd`: the page reloads with it in under 2 s. Add an autoload to `project.godot`: the game has it in about 5 s. Open a Phaser game: the same as before, and `npm test` passes |
| 2 | **The link.** The client with its pipes, `daichi_link.gd`: `hello`, status, console, errors, speed numbers, pause, step, speed, pictures, clips | Pause freezes a jump in the air, step moves it one frame, the game's own pause menu survives. A `null.foo()` shows once in the Console with its line |
| 3 | **Scenarios, Actions, toolkit.** JSON files in the index, runs, failures | The test Scenarios of section 4: ok, error at once, error later, wait that runs out, replaced, missing id. `daichi scenario check` and `daichi show scenario:…` give pictures |
| 4 | **Configs.** `config.gd` through `daichi content add`, `patch`, `reload` | Drag a slider: the hero speeds up at once. Reset. Side by side shows old and new. A game with `const … preload` doesn't move: the guide's warning is right |
| 5 | **The guide** and `daichi godot check`, `daichi godot run --headless` | An agent makes a small game from an empty folder with only the guide, without opening a window |
| 6 | **Fetch Godot** with a button | A PC without Godot, on Linux, Windows and macOS: Play works after one click |
| 7 | **Scene view 1, 2, 3, 5** | Open the platformer's `level.tscn`, click a tree, change its `position`: `git diff` shows one line. Undo puts the file back byte for byte |
| 8 | **Web release** | `daichi build` for web: no "daichi" in any file, the game runs from a plain web server |
| 9 | **Window mode** for C#: `daichi godot run`, `DAICHI_LINK`, `restart`, the debugger bytes | Godot's C# `dodge_the_creeps`: build, play, pause, a `.gd` Scenario that taps Start and sets `player.Speed` |
| 10 | **Character frames** | A Daichi character walks in a Godot game |
| 11 | **Scene view 4** (dragging), **Android and iOS builds** | |

Step 1's smallest test needs no Daichi at all: the page of section 5, the helper, and a plain file server. That is what ran here.

## 12. Risks and open questions

| Risk | What we do |
|---|---|
| **The look.** The Game view uses Compatibility. A Forward+ game looks different from its phone build | Say it in the info line. Offer `view: window`. New games start in Compatibility |
| **Godot changes.** The debugger's messages, `autoload_prepend` and the export classes are not promised to stay | The link and the helper are small and in one place. Test each new Godot version with the demos before allowing it |
| **Windows and macOS were not tried.** Paths, how the helper is stopped, macOS blocking a fetched program | Step 6 on both. On Windows the child ends with `taskkill /T`, so the recovery file (fact 25) can stay behind: delete it at the next start |
| **The helper's memory**, 750 MB for a small project | Close when idle |
| **Big games.** Largest tried: an 8.6 MB pack. A 500 MB pack would be copied into the page on each reload | Measure in step 1 with a big game. If slow, serve the pack with range requests or keep unchanged packs cached |
| **Plugins in the helper** can fail without a screen | Print its lines |
| **A `const` preload** in an existing game makes sliders do nothing | The guide. Not a check |

Not tried: gamepads, mouse capture, text fields, real phones, the WebCodecs recorder with Godot, GDExtension, games made with Godot below 4.8, window mode on a real desktop (only on a private display), hearing the mute, dragging in Scene view, a 3D scene in Scene view,
a rig in GDScript, Android and iOS export, a web release on the stores' portals.

Questions for the owner: may Daichi fetch Godot by itself after one click? Should a new Godot game default to GDScript and Compatibility? (Both: yes, is our advice.)

## 13. What I need from the shared part

1. **Godot starts with `view: page`, not `window`.** The README (line 171) calls the window "the first step" for any native engine. An engine that can export to web should use the page first; all of today's Play comes with it.
2. **`runtime_pkg::dev_command` must not be the only way to be "linked".** A pack should be able to give its own `DevCommand`.
3. **`restart` goes through a small program**, not the daemon: `start_proc` starts `daichi godot run`, and that starts and restarts the engine. The daemon sees one process. `DAICHI_LINK` is passed on. This fits Unity players and Unreal too.
4. **Scenarios in two files**: `<id>.scenario.json` for the words, `<id>.scenario.gd` for the code beside it. The README's JSON stays as it is.
5. **`scenario-done` gets `message?`** (why it failed). Today it has only `ok`, and the reason is in the console.
6. **`set {file, node, key, value}`, `pick {x, y}`, `open {scene}`** and `props.fields` with types as in section 6; `value` is text in the engine's own notation, plus a parsed value for the inspector.
7. **An undo step that holds a file's text**, for scene files an engine writes itself.
8. **`.scenario.json` and `.action.json` need the index changed**: `scenario_id`, `action_id` (`crates/index/src/code.rs`) and `classify` (`scan.rs`) take only `ts`, `tsx`, `js`, `mjs` today, and `actions::list` drops what isn't TypeScript or JavaScript.
9. **README, frame by frame:** worth adding that the play check and `show` open `?daichiCheck=1` without any `daichi=` (`crates/engine/src/scenarios.rs:757`, `crates/engine/src/show/mod.rs:330`). A client that starts only on `daichi=` never answers them.
10. **README, frame by frame, "Web only"**: it is right, and it also covers web exports of native engines, unchanged.
