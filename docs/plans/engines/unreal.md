# Unreal Engine 5 in Daichi

23 December 2026 · plan only. Builds on [README.md](README.md). Marks: **[ran]** seen here · **[doc]** read in Epic's or
NVIDIA's own pages · **[think]** not proven; the test that settles it is named (T1–T20, section 11).

**No Unreal was run for this plan.** It needs Epic's licence, which nobody here accepted. Everything on Daichi's side of the
wire was built and run against a stand-in game. Everything inside Unreal is from Epic's pages or marked [think].

> **Read [pattern.md](pattern.md) first; it wins.** What this plan found out about the engine stands. How it joins Daichi (its own clock and
> client files, `Engine::…` in Rust, `can` in `hello`) is replaced by an engine pack and the kit: pattern, section 9.
>
> **What is built** is in [refactor.md](refactor.md), "Phases 15 and 16": facts and a guide in `engines/unreal/`, nothing that touches a running game. An engine joins as section 3 there says, so sections 5, 9 and 10 here
> are wrong about files and names in Daichi (`crates/engine/src/engines/`, `daichi content add`), not about the engine.

## 1. In short

- **Works well:** an Unreal game playing inside Daichi's Play, on the phone-sized frame, with mouse, touch, keys and sound. The game
  runs hidden and its picture is streamed into the page. We built this part and it works with a stand-in game.
- **Works after a small add-on is compiled into the game:** Scenarios, Actions, live Configs, pause, step, slow motion, watches.
- **Works partly:** a clean restart means starting the whole game again, so it is slower than in Phaser. Several screens at once
  costs a lot of memory. Scene view can show and read; editing comes later, through Unreal's own editor.
- **Doesn't work:** instant code changes, old and new played side by side from the same recording, frame-exact replays.
- **Agents can now build real Unreal games.** Since version 5.9 (10 December 2026) the editor has a full set of tools for
  agents: levels, Blueprints, screens, effects. Before, it was mostly C++ and scripts.
- **How hard:** the hardest of the seven engines. Each user needs a big download, a C++ compiler, 32 GB of memory and a good graphics card.
- **Our advice:** do it last. The first step is small and useful alone; decide on the rest after seeing it on a PC that has Unreal.
- **It depends on:** the owner accepting Epic's licence on one PC. Without that nobody can finish or check this.

## 2. What we checked

`D/` = `https://dev.epicgames.com/documentation/en-us/unreal-engine/`. Epic's API pages are for 5.9, read 23 December 2026.

| Fact | Sure | Where |
|---|---|---|
| 5.9 is current, released 10 December 2026 | [doc] | `D/unreal-engine-5-9-release-notes`, [forum post](https://forums.unrealengine.com/t/unreal-engine-5-9-released/2880274) |
| 5.9 has an experimental web build (WebAssembly + WebGPU). Older advice "no web export since 4.24" is out of date | [doc] | `D/packaging-your-project-for-webassembly` |
| It needs C++ in the project, emsdk exactly 6.0.10, a page with isolation headers, Chrome 133+; Windows is the documented host | [doc] | same |
| Which engine build it needs: the guide says Launcher build or source, the release post says source only | sources disagree | same two pages |
| 5.9 has Unreal MCP (experimental): starts with the editor at `http://127.0.0.1:8000/mcp`, no authentication, one call at a time | [doc] | `D/unreal-mcp-in-unreal-editor` |
| Its tools make and edit actors, Blueprints, UMG screens, materials, Niagara, MetaSounds, Sequencer; `All Toolsets` must be switched on | [doc] | same |
| An editor started by an agent takes `-ModelContextProtocolPort=<port>`, so it doesn't clash with the user's | [doc] | same |
| Python runs only in the editor, never in the running game, not even in Play In Editor | [doc] | `D/scripting-the-unreal-editor-using-python` |
| Pixel Streaming 2 streams a game with `-PixelStreamingSignallingURL`, `-PixelStreamingID`; Epic recommends `-RenderOffscreen` | [doc] | `D/unreal-engine-pixel-streaming-reference` |
| Streaming the editor is experimental: `-EditorPixelStreamingStartOnLaunch=true`, whole editor or level viewport | [doc] | `D/pixel-streaming-in-editor` |
| Stream page and server are open source, MIT, on npm for 5.8; no 5.9 packages yet | [ran] | [EpicGames/PixelStreamingInfrastructure](https://github.com/EpicGames/PixelStreamingInfrastructure) branch UE5.8, commit 3dd2ae8 |
| Epic's stream page works in an iframe scaled like Daichi's; extra `?daichi=…` settings do no harm; input positions stay right | [ran] | that repo's mock streamer, Chrome 156 |
| Page size reaches the game (390×844 asked, 390×844 streamed); turning the frame resizes it | [ran] | same |
| After a click the frame does **not** get the keyboard unless the page calls `window.focus()` | [ran] | same |
| Two viewers of one game fight over its size: the last one wins. So one running game per screen | [ran] | same |
| The page looks for its game every 3 s by default; `StreamerAutoJoinInterval: 500` fixes a slow start | [ran] | same |
| Our runner (section 5): start, scenario before ready, pause, picture, clip, second screen, stuck, crash, restart, reconnect | [ran] | stand-in game, Daichi's real `runtime/src/core/link.ts` |
| A page like the 5.9 web build is **not** isolated in Daichi's iframe (won't start), and **is** in the desktop app's webview | [ran] | Chrome 156, Electron 45.2.3 |
| `SetGamePaused` stops actor ticks; actors and Enhanced Input actions can opt out. Timers stop too, say users on Epic's forum | [doc], forum | `D/API/Runtime/Engine/UGameplayStatics`, `…/FTickFunction` (`bTickEvenWhenPaused`), `UInputAction` (`bTriggerWhenPaused`) |
| What pausing does to UMG animation, Niagara, Chaos: no official page found | open | T4 |
| GeForce cards: at most 12 video encodes at once per PC. One chip encodes H.264 1080p at about 230–980 frames a second, by quality | [doc] | [NVENC note 13.1](https://docs.nvidia.com/video-technologies/video-codec-sdk/13.1/nvenc-application-note/index.html) |
| Live Coding: editor, Play In Editor, and packaged desktop builds attached to the editor | [doc] | `D/using-live-coding-to-recompile-unreal-engine-applications-at-runtime` |
| 32 GB memory and 8 GB graphics memory recommended | [doc] | `D/hardware-and-software-specifications-for-unreal-engine` |
| Module type `DeveloperTool` loads only where developer tools are built; modules and plugins can deny whole configurations | [doc] | `D/API/Runtime/Projects/EHostType__Type`, `…/FModuleDescriptor`, `…/FPluginReferenceDescriptor` |
| Licence from 5.9: source may be shared publicly; 5% royalty after the first $1M of a product; paid seats above $10M company revenue | second-hand | [gamingonlinux.com](https://www.gamingonlinux.com/2026/12/epic-games-get-more-generous-with-the-new-unreal-engine-5-9-eula/). Epic's own page refuses automated reading, so it was not read |

**Engine source is now public** (`github.com/UnrealEngine/UnrealEngine`), but its front page says downloading it means accepting the
licence. It was not read. Once the owner accepts, an agent can settle many [think] lines by reading it.

## 3. How games in this engine are made

| Project | How to know it | Support |
|---|---|---|
| C++ project (templates or by hand) | `<Name>.uproject` with `Modules`, plus `Source/` | **first**, 5.9, Windows and Linux |
| Blueprint only | `.uproject` without `Modules`, no `Source/` | picture, input, console and restart work with no compiler. For the rest the agent adds one C++ class |
| Mostly Blueprint with a little C++ | as C++ | first; this is what 5.9 agents will make most |
| 5.6–5.8 project | `.uproject` `EngineAssociation: "5.8"` | Play should work (Pixel Streaming 2 is there since 5.5 [doc]); agents have fewer tools. Not first |
| Built from source | `EngineAssociation` is a GUID or empty | works once the engine path is set |
| UEFN / Verse / Fortnite | `.uefnproject` [think] | no: it runs inside Fortnite. Verse was not found as a way to make ordinary 5.9 games |
| Game in a subfolder of the repo | `.uproject` below the root | look at most two folders deep; ask when there are several |

**What agents write as text:** C++, `.uproject`, `.uplugin`, `*.Build.cs`, `*.Target.cs`, `Config/*.ini`, JSON, CSV, Python for the editor.
**What they can't:** `.uasset` and `.umap` are binary. Levels, Blueprints, screens, materials and sounds are made through the running
editor: Unreal MCP, or Python with `unreal.ScopedEditorTransaction` [doc].

**Honest list of what is realistic:** small 3D action, puzzle, driving, walking and first-person games from Epic's templates. 2D and small
phone games are better in Phaser or Godot: an Unreal game is big and takes minutes to build.

**One engine folder per version.** The `.uproject` names a version, not a place. Daichi needs the folder: a setting (section 13).

## 4. Play, piece by piece

### 4.0 The shape

```
Daichi's frame ── page (http://localhost:PORT/?daichi=game&scenario=…&daichiLink=…)
                    │  Daichi's own Link class, unchanged        picture, sound, input: WebRTC
                    ▼                                                   ▲
                  runner (play.mjs, Node) ── starts, stops, watches ── Unreal game, hidden (-game -RenderOffscreen)
                    ▲__________________ JSON messages ___________________│ Daichi add-on (C++)
```

- **The page is the link client**, exactly like a web game's page. So `run.client` with a `port` works in today's Daichi, with no change:
  Restart reloads the page, picking a Scenario reloads it with `?scenario=…`, each screen in Devices opens its own page. [ran]
- **The runner owns the game process.** When the game crashes or hangs, the page and the link are still there to say so. [ran]
- **One running game per link session** (`game`, `grid-tablet`, `compare-old-…`). [ran]
- The game never sees Daichi's token.
- We don't use `view: window` or `view: frames`. A window of its own stays possible for the user (Unreal's editor), outside Daichi.

Three ways to run were compared:

| Way | Good | Bad | Use |
|---|---|---|---|
| `UnrealEditor <proj> <map> -game` | real game process, no cooking, a crash hurts nothing else | start-up time each restart; needs assets saved to disk | **Play** |
| Play In Editor | restart is quick; sees unsaved edits; Live Coding [doc] | one at a time; a crash takes the editor and unsaved work down | later option (step 8) |
| Packaged Development build | closest to the real thing | minutes per change | checks before release |

### 4.1 Start, ready, stop

**Today:** `start_proc` runs `run.client.cmd`, ready means the port answers.
**Here:** `run.client = { "cmd": "node .daichi/unreal/play.mjs <UnrealEditor> <Name>.uproject /Game/Maps/Start", "port": 5190 }`. Until step 2 the engine's path is written in the command, so it only fits this PC. The map goes right after
the project; that is Epic's order [doc, `D/command-line-arguments-in-unreal-engine`]. The runner opens its port at once and starts the game,
so `watch_port`'s 3 minute limit (`procs.rs`) never matters. The page says "Starting the game…" until the first picture. [ran]

| Wrong | What happens |
|---|---|
| First start compiles shaders for many minutes | The note stays; Unreal's log lines run in the console, so the user sees progress. Epic says a slow part is made once and kept in the Derived Data Cache [doc]. T2 measures it |
| Engine folder wrong or missing | the runner prints the system's error and ends; Daichi shows the run as failed |
| C++ not compiled, or compiled for another version | Unreal can't load the module and quits; `-Unattended` stops it asking in a dialog [doc]. Last 40 lines are shown as the error. T3 |
| Port taken | the run fails today, because only Vite commands can move. Fixed in section 10 |

**Stop:** Daichi ends the process group. Risk: Unreal may start a shared helper (`zenserver`, the cache [doc: default since 5.4]) that the user's own editor also
uses; ending the group could end that too [think]. T5 checks. If so, start the game with `detached: true` and end only it.

### 4.2 The picture

Pixel Streaming 2, H.264 on the graphics card's video chip (NVIDIA, AMD, Apple M) [doc]. Page settings: `MatchViewportRes` sends
`Resolution.Width/Height` when the frame changes; `ViewportResScale: min(devicePixelRatio, 2)` makes dense screens sharp:
390×844 at density 3 streamed 780×1688 [ran]. Whether the real game obeys needs `-AllowPixelStreamingCommands` or not is T1; the runner passes it.

- Delay: with a software encoder in a busy test it was 66–250 ms from click to picture, with worse spikes [ran]. That says little about a real card. T1 measures. Epic
  gives about 9 ms for encoding 1080p [doc].
- Fine lines and text look a little softer than the real thing. Say so in the guide: judge sharpness in a picture taken by the game (4.16).
- No video chip: `VP8`/`VP9` on the processor [doc]. Slow but works.
- A minimised normal window stops picture and input [doc]; `-RenderOffscreen` avoids it.

### 4.3 Input

The page sends mouse, touch, keys and gamepad over the stream [ran: mouse, keys; touch reached the page only]. In Unreal it arrives as normal input, so Enhanced Input
works as with a real mouse [think], T1.

- **Keyboard:** the player page swallows the click, so the frame doesn't get focus. The page calls `window.focus()` on `pointerdown`. [ran]
- **First-person games** need the mouse held. The add-on sends `{type:"mouse", locked}` when the player controller's cursor is shown or hidden; the page switches
  the player's mouse mode while running (`Flags.HoveringMouseMode`; its listener re-registers the mouse, read in source). T6.
- **Text fields:** the player has an on-screen keyboard event for them (`ShowOnScreenKeyboardEvent`, read in source). T6.
- **Gamepad:** `GamepadInput: true`; the frame already allows `gamepad`.

### 4.4 Devices, turning, safe areas

- Size and turning: frame size, as above. [ran]
- Safe area: the page passes `safe` on; the add-on calls `FSlateApplication::Get().SetCustomSafeZone(FMargin)` [doc: exists on `FSlateApplicationBase`]. The `SafeZone` widget in UMG
  follows safe areas [doc]. Whether the margin is in pixels or a share of the screen isn't on the page: T7.
- To see the phone's simpler lighting on a PC, add `-FeatureLevelES31` to the run command [doc: listed]. T7.
- **Several screens:** each is a whole Unreal game: gigabytes of memory each [think], T8. Show one screen at first, up to three when the user adds them.

### 4.5 Mute

As today: the desktop app mutes its webview, and the page's `<video>` carries the sound. No message needed.
- An app without focus may be silenced by its settings [think]; the add-on calls `FApp::SetUnfocusedVolumeMultiplier(1.f)` [doc].
- The hidden game may also play through the PC's speakers, so the user hears it twice [think]. T9 finds out and tries, in order: `FApp::SetVolumeMultiplier(0)` with the stream still
  heard, then a null audio device.

### 4.6 Pause, step, speed

**Today:** Phaser stops its loop; Three holds the page's clocks. **Here**, in the add-on (code in section 5):

- **Pause:** `UGameplayStatics::SetGamePaused(World, true)`. Remember if the game had paused itself, and don't undo that on Play.
- **Step:** fixed frame of 1/60 s (`FApp::SetUseFixedTimeStep`, `SetFixedDeltaTime`), let one world tick through, pause again at the end of that frame.
- **Speed:** `AWorldSettings::DemoPlayTimeDilation`, "additional time dilation" [doc]. `GetEffectiveTimeDilation()` multiplies all sources [doc], so the game's own
  slow motion (`SetGlobalTimeDilation`) keeps working under ours.

| Thing | Pause stops it | Speed changes it |
|---|---|---|
| Actor and component `Tick` | yes [doc]; not those with `bTickEvenWhenPaused` | yes |
| World timers, `Delay` in Blueprint | timers yes [forum]; Delay [think] T4 | yes [think] |
| Timers on the Game Instance | [think] T4 | T4 |
| Chaos physics | [think] yes, T4 | yes [think] |
| Skeletal animation, montages, Sequencer | [think] yes, T4 | yes [think] |
| Niagara | [think] yes, T4 | yes [think] |
| UMG animation, widget `NativeTick` | **probably not** [think] T4 | T4 |
| Sound | game sounds pause: `FAudioDevice::HandlePause` "when entering or leaving pause mode" [doc]; UI sounds may not. T4 | no: pitch stays |
| Materials using Time | T4 | T4 |
| Video (Media Player), threads, HTTP | no [think] | no |

**Decision rule after T4.** If widgets or anything else visible keeps moving, try `UWorld::SetShouldTick(false)` ("whether this world is ticked by the engine, use at your own
risk" [doc]). If the picture still streams, use it instead: it also can't mix with the game's own pause. If not, keep `SetGamePaused` and tell the user "menus keep moving".

Goes wrong: `SetGamePaused` returns false when the game forbids it (no player yet, multiplayer client). Then `status.paused` stays false and the button jumps back. While a level loads, the add-on
pauses as soon as the new world is there (`FCoreUObjectDelegates::PostLoadMapWithWorld` [doc]).

### 4.7 Start over

Reloading the page ends the game process and starts a new one: truly clean, also Game Instance, statics and singletons. [ran with the stand-in: the old copy ends, the new one answers]
- How long is T2. **Rule:** if it takes over 10 s on a normal PC, the runner keeps one spare game started and waiting, and swaps to it. Costs double memory, so it's a setting, off by default.
- Save games stay on disk between runs, as in the real game. A Scenario that needs a clean save deletes its slot first.

### 4.8 Scenarios on a fresh start

- Listed from `.daichi/scenarios/<group>/<id>.scenario.json` (README, part 4). Code: C++ registered under the same id (section 5).
- Page opens with `?scenario=boss&inputs=…` → runner restarts the game → on connect the add-on gets `attach`, `safe`, `scenario {id, inputs}` in that order. A Scenario picked before the game is ready
  waits in the runner. [ran]
- The add-on opens the Scenario's map if it isn't open (`UGameplayStatics::OpenLevel` [doc]), waits for the player, runs the steps, then sends `scenario-done {id, ok}`, and 0.6 s later `scenario-shot`.
- Scenario code runs on the game's own thread over many frames. C++ has no simple `await` in Unreal, so a Scenario is a **list of steps** (`Until`, `Do`, `Tap`…) and the add-on does one after another.

| Wrong | What we do |
|---|---|
| Id not in the game | `error` "no Scenario boss in the game; rebuild it?" and `scenario-done ok:false`. No reload loop |
| Step never becomes true | after 30 s (`WAIT_MS` in `link/kit.ts`): `error` naming the step, `ok:false`; the game stays playable |
| Code crashes | the process ends; the runner reports the crash and the last lines. [ran] |
| Endless loop | the add-on stops answering the runner's beat; after 10 s an `error` says so. Restart works, because the runner ends the process. [ran] |
| New pick during the old one | normal pick: new process. Quick jump: the step list is dropped and the new one starts |

### 4.9 Quick jump, chapters

- `quickJump: true`: `play` then `scenario` go to the running game; it opens the map again in place. Game Instance, statics and saves are **not** reset. The guide tells the agent to call the game's own "new game" first.
  Because restarts are slow here, this is the recommended form.
- A chapter is `<id>.<key>`: the same step list, stopped at `D.Chapter("final-slam")`. The runner of steps goes from the start to that point at 8× speed [think: large steps can break physics]; T10. If that breaks the game, chapters run at normal speed.

### 4.10 The toolkit

| Tool | Here |
|---|---|
| `until(test)` | step that checks each frame, 30 s |
| `settled()` | three frames in which no watched widget or actor in view moved (same rule as `kit.ts`), 30 s |
| `happened(moment)` | waits for the Moment's name |
| `tap(name)` | actor by tag, then label, then name → `GetComponentsBoundingBox` centre → `ProjectWorldLocationToScreen`; or widget by name → middle of `GetCachedGeometry()`. Then `FSlateApplication` `ProcessMouseMoveEvent`, `ProcessMouseButtonDownEvent`, up one frame later [doc: all exist]. T11 |
| `press(action)` | `UEnhancedInputLocalPlayerSubsystem` `InjectInputForAction` [doc] for an Input Action; a key name goes through `ProcessKeyDownEvent` / `ProcessKeyUpEvent` |
| `frames(n)`, `step(name)` | counted in world ticks; `step` names the current step for the trace |

### 4.11 Events, Actions

- Event = action `<scenario>:<key>`; Action = `.daichi/actions/<group>/<id>.action.json` plus C++ under the same id. Both answer `action-done {id, ok, message}`. Daichi waits 30 s.
- `needsGame: false`: run `UnrealEditor-Cmd <proj> -run=pythonscript -script=<file>` [doc] for work on assets. Starting the editor takes long, so it is only worth it for batch jobs. A plain Node or shell script is better when it doesn't touch assets.
- An action that opens a level: answer after `PostLoadMapWithWorld`, not before.

### 4.12 Configs

- **File:** `Content/Tuning/<id>.tuning.json`, same format as everywhere. Listing, editing, saving already work.
- **Reader:** a small plugin `Plugins/Tuning` that ships with the game: `UTuning::Number("hero", "/jump/height", 420)`, `Bool`, `Text`, `Color`, `List`; also Blueprint nodes. It keeps one `FJsonObject` per file. C++
  can fill a struct with `FJsonObjectConverter::JsonObjectToUStruct` [doc].
- **Live:** `patch {file, ops}` changes that object in place and calls `OnChanged(file)`. `reload` replaces the content, `null` clears it. Many patches in one frame: apply all, call `OnChanged` once.
- **Draft, reset, undo:** unchanged: Daichi sends old values as a patch.
- **Copied at boot** (speed set in `BeginPlay`): the change shows only after a restart. Either read it where it is used, bind `OnChanged`, or mark the knob `apply: "restart"`.
- **Lists** (waves, levels): read by index each time. An actor already spawned keeps its old values; say so with `apply: "scene"`.
- **In a packaged game:** `DefaultGame.ini`, `[/Script/UnrealEd.ProjectPackagingSettings]`, `+DirectoriesToAlwaysStageAsUFS=(Path="Tuning")`; relative to `Content`, goes in the `.pak`, read with Unreal's file calls [doc]. One forum report says
  files weren't found that way, so T12 checks the packaged game.
- **Unreal's own ways:** `UPROPERTY` defaults, Data Tables, console variables. Daichi doesn't show them. Agents keep numbers a person would tune in tuning files, and may import the rest as they like.

### 4.13 Watches, Moments

- Watch: `Daichi::Watch(TEXT("speed"), [] { … }, "m/s")`; read 4 times a second, sent only when changed.
- Moment: `Daichi::Moment(TEXT("boss-slam"), [](FVector At) { … })`; `moment {id, at}` calls it. `at {x, y}` becomes a world point through `GetHitResultAtScreenPosition` [doc: exists]. A Moment the game plays itself calls `Daichi::Happened(TEXT("boss-slam"))`.
- `scenario-trace`: ids of tuning files read, Moments and steps while the Scenario ran.

### 4.14 Console, errors, speed numbers

- Console: the runner reads the game's output (`-stdout` [doc]) and turns each line into `log`; `Error:`/`Fatal:` red, `Warning:` yellow. Lines from before the page opened are kept (300). [ran] On Windows use `UnrealEditor-Cmd.exe`, the console version [think], T3.
- Crash: `error` with the last 40 lines. [ran] Unreal's own report is in `Saved/Crashes`; the guide points there.
- `ensure` failures print a stack and the game goes on; they show red.
- `perf` once a second from the add-on: frames counted between two `FCoreDelegates::OnEndFrame` seconds. The stream itself costs some speed; `t.MaxFPS 60` [doc] keeps the numbers calm.

### 4.15 Several copies, reconnecting, hidden

- Daichi restarts: Daichi ends its processes on shutdown as today. If only the link drops, the page's `Link` reconnects and the game never notices. [ran]
- The add-on's socket drops: it tries again each second; the runner sends `attach` when the page comes.
- Hidden Play tab: `SharedGame.tsx` pauses it as today. A closed extra screen: its game ends after 5 s. [ran]
- After 50 or more file changes Daichi sends `reload-page` (`BIG_BATCH`). The page ignores it on purpose: a compile would restart the game.

### 4.16 Pictures and clips

- **Picture:** `capture` takes the streamed frame at full size. [ran] For a perfect one the add-on uses `FScreenshotRequest::RequestScreenshot` with `UGameViewportClient::OnScreenshotCaptured()` [doc] and answers `capture-shot` with PNG base64. T13.
- **Clip:** `forwardCapture` from `runtime/src/core/capture.ts` records the page's frames and sound, unchanged; pieces arrived [ran].
- **Beautiful clips for the store:** Movie Render Queue from the command line, `UnrealEditor-Cmd <proj> <map> -game -LevelSequence=… -MoviePipelineConfig=…` [doc]. Slow, best quality, needs a Level Sequence made by the agent.

### 4.17 Frame by frame

`crates/engine/src/show` controls a page's clock, so it can't be used. Instead: pause, then n times `step` and a picture from the game. With `-Deterministic` (fixed step and seed [doc]) the same strip comes out nearly the same. Works for any
engine that can pause, step and capture, so it belongs to the shared part (section 13). Until then `daichi show` says it isn't available for Unreal.

### 4.18 Old and new side by side

Two games run at once in `compare-old-…` and `compare-new-…`, each with its own tuning values. Both can be played by hand. **Playing the same recording in both doesn't work and says so** (`replay` missing from `can`): physics and
streaming differ from run to run. Memory: two whole games.

### 4.19 How the agent runs and looks at the game

- **While building:** Unreal MCP in the agent's own editor: viewport pictures, actor lists, Blueprint compile results, automation tests [doc].
- **While playing:** open `http://localhost:<port>/?session=agent` in its headless browser: its own copy of the game, so the user's isn't touched. [ran] Opening the page **without** `session` restarts the user's game.
- **Tests:** `UnrealEditor-Cmd <proj> -ExecCmds="Automation RunTest <name>;Quit" -Unattended -ReportExportPath=<dir>` [doc].

## 5. The add-on

### 5.1 The files

| File | Goes to | In the release? |
|---|---|---|
| `play.mjs`, `page.html`, `page.bundle.js` (1.6 MB, bundled, no `npm install`) | `.daichi/unreal/`, replaced when Daichi updates | no, not part of the project Unreal sees |
| `Plugins/Daichi/` (C++: link, pause, Scenarios, toolkit, tree) | the project, replaced when Daichi updates | no: Shipping denied twice |
| `Source/<Name>Daichi/` (the agent's Scenario, Action, Moment, watch code) | the project, agent's own | no: same |
| `Plugins/Tuning/` (reads tuning files) | the project | **yes**, the game needs it, like the reader in a Phaser game |

The `.uproject` lines (field names from Epic's descriptor pages [doc]):

```json
"Modules": [ { "Name": "MyGame", "Type": "Runtime", "LoadingPhase": "Default" },
             { "Name": "MyGameDaichi", "Type": "DeveloperTool", "LoadingPhase": "Default", "TargetConfigurationDenyList": ["Shipping"] } ],
"Plugins": [ { "Name": "Tuning", "Enabled": true },
             { "Name": "Daichi", "Enabled": true, "Optional": true, "TargetConfigurationDenyList": ["Shipping"] },
             { "Name": "PixelStreaming2", "Enabled": true, "TargetConfigurationDenyList": ["Shipping"] } ]
```

In `<Name>.Target.cs` and `<Name>Editor.Target.cs` Epic wants extra modules in `ExtraModuleNames` [doc, `D/gameplay-modules-in-unreal-engine`]: add `<Name>Daichi` there only when `Target.Configuration` isn't `Shipping`.
`Plugins/Daichi/Daichi.uplugin` has one module `Daichi` with the same `Type` and deny list. `Daichi.Build.cs`: public `Core, CoreUObject, Engine, Json`; private `WebSockets, Slate, SlateCore, InputCore,
EnhancedInput, UMG`. The game's own module never names Daichi, so deleting the two folders and the lines that name them leaves a normal game.

**Proof for a release:** build Shipping, then search the packaged program for `DAICHI_GAME` (the variable the add-on reads), both as plain text and as two-byte text, which Unreal uses on Windows, and list the `.pak` for `Daichi`. Both must find nothing. T14.

**Compiling:** the plugin is C++ source, so the user needs the compiler Epic asks for (Visual Studio 2026 or 2022 17.14; Xcode 26.1.1; clang 20.1.8 on Linux [doc: release notes]).
Daichi can't ship ready-made binaries: they'd be per engine version and per system, and building them needs the licence. No compiler → Play still has picture, input, restart, console and crash reports.

### 5.2 The runner (this ran; `out/play.mjs` is it, bundled)

Packages: `@epicgames-ps/lib-pixelstreamingsignalling-ue5.8@0.2.1`, `…common-ue5.8@0.1.1`, `…frontend-ue5.8@0.1.5` (all MIT), `express@5`, `ws@8`. Bundle:
`esbuild play.mjs --bundle --platform=node --format=esm --minify --banner:js='import{createRequire as __r}from"node:module";const require=__r(import.meta.url);'`

```js
// Runs an Unreal game for Daichi's Play and shows it as a page:
//   node play.mjs <UnrealEditor> <project.uproject> [more Unreal options]
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import signalling from "@epicgames-ps/lib-pixelstreamingsignalling-ue5.8";
import express from "express";
import { WebSocketServer } from "ws";

const [editor, project, ...more] = process.argv.slice(2);
const here = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PORT);
/** One running copy of the game per link session (`game`, `grid-…`, `compare-…`). */
const games = new Map();
let count = 0;

const app = express();
app.get("/", (_q, r) => r.sendFile("page.html", { root: here }));
app.get("/page.bundle.js", (_q, r) => r.sendFile("page.bundle.js", { root: here }));
const http = createServer(app);

// The player pages, the game's own socket and Unreal's stream each get their own path or port, on this computer only.
const free = () => new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const streamerPort = await free();
signalling.InitLogging({ logDir: `${tmpdir()}/daichi-unreal`, logMessagesToConsole: "none", logLevelConsole: "error", logLevelFile: "info" });
const players = createServer(); // never listens: it only hands its upgrades to the stream's server
new signalling.SignallingServer({ httpServer: players, streamerPort, streamerWsOptions: { host: "127.0.0.1" }, peerOptions: {} });

const sockets = new WebSocketServer({ noServer: true, maxPayload: 32 << 20 });
const key = randomUUID(); // only the copies started here know it
http.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://x");
  const own = url.pathname === "/addon" ? url.searchParams.get("key") === key : req.headers.origin === `http://${req.headers.host}`;
  if (!own) return socket.destroy(); // another website open in the browser can't reach the game
  if (url.pathname !== "/game" && url.pathname !== "/addon") return players.emit("upgrade", req, socket, head);
  sockets.handleUpgrade(req, socket, head, (ws) => (url.pathname === "/game" ? page : addon)(ws, url.searchParams.get("session") ?? "game"));
});

const send = (ws, msg) => { if (ws?.readyState === 1) ws.send(typeof msg === "string" ? msg : JSON.stringify(msg)); };

function start(session) {
  const g = { session, id: `${session}-${++count}`, page: games.get(session)?.page, addon: undefined, waiting: [], used: false, last: [] };
  games.set(session, g);
  g.child = spawn(editor, [project, ...more, "-game", "-RenderOffscreen", "-ForceRes", "-ResX=1280", "-ResY=720", "-Unattended", "-NoSplash",
    "-stdout", "-AllowPixelStreamingCommands", `-PixelStreamingID=${g.id}`, `-PixelStreamingSignallingURL=ws://127.0.0.1:${streamerPort}`],
    { env: { ...process.env, DAICHI_GAME: `ws://127.0.0.1:${PORT}/addon?session=${session}&key=${key}` }, stdio: ["ignore", "pipe", "pipe"] });
  for (const out of [g.child.stdout, g.child.stderr]) createInterface({ input: out }).on("line", (line) => {
    if (session === "game") console.log(line);
    const level = /\b(Fatal|Error): /.test(line) ? "error" : /\bWarning: /.test(line) ? "warn" : "log";
    const msg = { type: "log", level, message: line.slice(0, 4000) };
    g.last = [...g.last, msg].slice(-300); // the start-up lines wait for the page
    send(g.page, msg);
  });
  g.child.on("error", (e) => { console.error(String(e)); process.exitCode = 1; });
  g.child.on("exit", (code, signal) => {
    if (games.get(session) !== g || g.stopping) return;
    games.delete(session);
    if (code !== 0) send(g.page, { type: "error", message: `The game crashed (${code ?? signal}).`, stack: g.last.slice(-40).map((m) => m.message).join("\n") });
    send(g.page, { type: "note", text: code === 0 ? "The game closed." : "The game crashed. Restart to run it again." });
  });
  return g;
}

function stop(g) {
  return new Promise((done) => {
    if (!g || g.child.exitCode !== null || g.child.signalCode !== null) return done();
    g.stopping = true;
    g.child.once("exit", done);
    g.child.kill();
    setTimeout(() => g.child.kill("SIGKILL"), 3000).unref();
  });
}

/** Daichi's page for one copy. Opening it again (Restart, another Scenario) means a clean start. */
function page(ws, session) {
  ws.once("message", async (data) => {
    const { scenario, inputs, safe } = JSON.parse(String(data));
    let g = games.get(session);
    if (!g || g.used) { send(ws, { type: "note", text: "Starting the game…" }); await stop(g); g = start(session); }
    g.used = true;
    g.page = ws;
    const first = [{ type: "attach" }, safe && { type: "safe", insets: safe }, scenario && { type: "scenario", id: scenario, inputs }].filter(Boolean);
    const toGame = (msg) => (g.addon ? send(g.addon, msg) : g.waiting.push(msg));
    send(ws, { type: "stream", id: g.id });
    for (const m of g.last) send(ws, m);
    for (const m of first) toGame(m);
    ws.on("message", (m) => toGame(String(m)));
    ws.on("close", () => { if (g.page === ws) { g.page = undefined; if (session !== "game") setTimeout(() => { if (!g.page && games.get(session) === g) { games.delete(session); void stop(g); } }, 5000); } });
  });
}

/** The Daichi plugin inside one copy. */
function addon(ws, session) {
  const g = games.get(session);
  if (!g) return ws.close();
  g.addon = ws;
  let alive = Date.now(), told = false;
  for (const m of g.waiting.splice(0)) send(ws, m);
  ws.on("message", (data) => {
    const text = String(data);
    if (text === '{"type":"beat"}') { alive = Date.now(); told = false; return; }
    send(g.page, text);
  });
  ws.on("close", () => { if (g.addon === ws) g.addon = undefined; });
  // A game stuck in a loop stops answering. Say so: only the person or the agent decides to restart it.
  const beat = setInterval(() => {
    if (ws.readyState !== 1) return clearInterval(beat);
    if (Date.now() - alive > 10_000 && !told) {
      told = true;
      send(g.page, { type: "error", message: "The game has not answered for 10 seconds: it is stuck or loading something big. Restart runs it again." });
    }
    send(ws, { type: "beat" });
  }, 2000);
}

start("game");
http.listen(PORT, "127.0.0.1", () => console.log(`Local: http://127.0.0.1:${PORT}/`));
```

### 5.3 The page (this ran)

Bundle: `esbuild page.ts --bundle --minify --outfile=page.bundle.js`. `daichi-runtime` stands for `runtime/src`. `page.html`:

```html
<!doctype html><meta charset="utf-8"><title>Game</title>
<style>html,body,#game{margin:0;width:100%;height:100%;background:#000;overflow:hidden}
#note{position:fixed;inset:0;display:grid;place-items:center;color:#999;font:14px system-ui;pointer-events:none}#note[hidden]{display:none}</style>
<div id="game"></div><div id="note">Starting the game…</div><script src="page.bundle.js"></script>
```

`page.ts`:

```ts
// The page Play shows for an Unreal game: its picture and sound over WebRTC, and Daichi's link passed on to the game.
import { Config, Flags, PixelStreaming } from "@epicgames-ps/lib-pixelstreamingfrontend-ue5.8";
import { forwardCapture } from "./daichi-runtime/core/capture";
import { type DaichiMessage, Link, readMode, type RuntimeMessage } from "./daichi-runtime/core/link";

const q = new URLSearchParams(location.search);
const mode = readMode(location.search);
const session = (mode.link && new URL(mode.link).searchParams.get("session")) || q.get("session") || "game";
const note = document.getElementById("note") as HTMLElement;
const say = (text: string) => { note.textContent = text; note.hidden = !text; };

// 1. The picture: the runner names the stream of the copy it just started.
const video = () => document.querySelector<HTMLVideoElement>("#game video");
let config: Config | undefined;
function show(id: string) {
  config = new Config({ initialSettings: {
    AutoConnect: true, AutoPlayVideo: true, WaitForStreamer: true, MaxReconnectAttempts: 100000, StreamerAutoJoinInterval: 500, StreamerId: id,
    HoveringMouse: true, MatchViewportRes: true, ViewportResScale: Math.min(devicePixelRatio, 2), KeyboardInput: true, MouseInput: true, TouchInput: true, GamepadInput: true } });
  const stream = new PixelStreaming(config, { videoElementParent: document.getElementById("game") as HTMLElement });
  stream.addEventListener("playStream", () => say(""));
  stream.addEventListener("playStreamRejected", () => { const v = video(); if (v) { v.muted = true; void v.play(); } });
}
addEventListener("pointerdown", () => {
  window.focus(); // the player stops the event's default, so the frame wouldn't get the keyboard by itself
  for (const m of document.querySelectorAll<HTMLMediaElement>("video, audio")) m.muted = false;
}, true);

// 2. The runner: it starts this page's copy of the game, and passes messages between the game and Daichi's link.
const link = mode.mode === "game" && mode.link ? new Link(mode.link) : undefined;
const game = new WebSocket(`ws://${location.host}/game?${new URLSearchParams({ session })}`);
game.onopen = () => game.send(JSON.stringify({ type: "start", scenario: mode.scenario, inputs: mode.inputs, safe: mode.safe }));
game.onmessage = (e) => {
  const msg = JSON.parse(String(e.data)) as RuntimeMessage | { type: "note"; text: string } | { type: "stream"; id: string } | { type: "mouse"; locked: boolean };
  if (msg.type === "note") say(msg.text);
  else if (msg.type === "stream") { show(msg.id); link?.send({ type: "hello", engine: "unreal", version: "", mode: "game" }); }
  else if (msg.type === "mouse") config?.setFlagEnabled(Flags.HoveringMouseMode, !msg.locked); // a first-person game holds the mouse
  else link?.send(msg);
};
game.onclose = () => say("The game stopped.");
if (link) {
  for (const type of ["play", "pause", "step", "timescale", "scenario", "action", "patch", "reload", "moment", "safe",
    "pick", "select", "retention-new-player"] as DaichiMessage["type"][])
    link.on(type, (msg) => { if (game.readyState === WebSocket.OPEN) game.send(JSON.stringify(msg)); });
  // Pictures and clips are made here, from the frames the page shows.
  const canvas = document.createElement("canvas");
  const drawn = new Set<() => void>();
  const paint = (v: HTMLVideoElement) => {
    if (canvas.width !== v.videoWidth) canvas.width = v.videoWidth;
    if (canvas.height !== v.videoHeight) canvas.height = v.videoHeight;
    canvas.getContext("2d")?.drawImage(v, 0, 0);
  };
  const draw = () => {
    const v = video();
    if (v?.videoWidth && drawn.size) { paint(v); for (const cb of drawn) cb(); }
    if (v) v.requestVideoFrameCallback(draw); else setTimeout(draw, 200);
  };
  draw();
  forwardCapture(link, {
    canvas: () => { const v = video(); if (v?.videoWidth) paint(v); return canvas; },
    snapshot: async () => { const v = video(); if (!v?.videoWidth) return undefined; paint(v); return canvas.toDataURL("image/png"); },
    onFrame: (cb) => { drawn.add(cb); return () => drawn.delete(cb); },
    audio: () => { const v = video()?.srcObject; return v instanceof MediaStream && v.getAudioTracks().length ? new MediaStream(v.getAudioTracks()) : undefined; },
  });
}
```

### 5.4 Inside Unreal (**not compiled here**; names marked [doc] above are from Epic's 5.9 pages)

```cpp
// Plugins/Daichi/Source/Daichi/Private/DaichiLink.cpp — one per running game, made by the engine with the Game Instance.
bool UDaichiLink::ShouldCreateSubsystem(UObject* Outer) const   // UGameInstanceSubsystem
{
	return !Url().IsEmpty();                                     // without Daichi it doesn't exist
}
FString UDaichiLink::Url() { return FPlatformMisc::GetEnvironmentVariable(TEXT("DAICHI_GAME")); }

void UDaichiLink::Initialize(FSubsystemCollectionBase& Collection)
{
	FApp::SetUnfocusedVolumeMultiplier(1.f);
	Connect();
	LoadedHandle = FCoreUObjectDelegates::PostLoadMapWithWorld.AddUObject(this, &UDaichiLink::OnWorld);
	// The core ticker runs every frame, also while the game is paused.
	TickHandle = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateUObject(this, &UDaichiLink::Tick), 0.f);
}

void UDaichiLink::Connect()
{
	FModuleManager::LoadModuleChecked<FWebSocketsModule>(TEXT("WebSockets"));
	Socket = FWebSocketsModule::Get().CreateWebSocket(Url());
	Socket->OnMessage().AddUObject(this, &UDaichiLink::OnMessage);
	Socket->OnClosed().AddWeakLambda(this, [this](int32, const FString&, bool) { RetryAt = FPlatformTime::Seconds() + 1.0; });
	Socket->OnConnectionError().AddWeakLambda(this, [this](const FString&) { RetryAt = FPlatformTime::Seconds() + 1.0; });
	Socket->Connect();                                          // Tick calls Connect() again when RetryAt has passed
}

void UDaichiLink::OnMessage(const FString& Text)
{
	TSharedPtr<FJsonObject> Msg;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Msg) || !Msg) return;
	const FString Type = Msg->GetStringField(TEXT("type"));
	if (Type == TEXT("beat")) Socket->Send(Text);                // must come from the game's thread: it proves the game isn't stuck
	else if (Type == TEXT("attach")) { SendHello(); SendScenarios(); SendStatus(); }
	else if (Type == TEXT("pause")) { bWanted = true; Hold(true); }
	else if (Type == TEXT("play")) { bWanted = false; Hold(false); }
	else if (Type == TEXT("step")) Step();
	else if (Type == TEXT("timescale")) { Scale = Msg->GetNumberField(TEXT("scale")); ApplyScale(); }
	else if (Type == TEXT("scenario")) Runs.Start(Msg.ToSharedRef());
	// … action, patch, reload, moment, safe, pick, select: one line each
}

/** Holds the game, and gives it back as it was: a pause of the game's own stays. */
void UDaichiLink::Hold(bool bOn)
{
	UWorld* World = GetGameInstance()->GetWorld();
	if (!World || bOn == bHeld) return;
	if (bOn)
	{
		bGameHadPaused = World->IsPaused();
		bHeld = bGameHadPaused || UGameplayStatics::SetGamePaused(World, true);
	}
	else
	{
		bHeld = false;
		if (!bGameHadPaused) UGameplayStatics::SetGamePaused(World, false);
	}
	SendStatus();                                                // tells the truth when the game refused
}

/** One frame of 1/60 s, also when the game had paused itself. OnTicked and OnFrameEnd are bound once, in Initialize. */
void UDaichiLink::Step()
{
	UWorld* World = GetGameInstance()->GetWorld();
	if (!World || !bHeld || bStepping) return;
	bStepping = true; bTicked = false;
	bOldFixed = FApp::UseFixedTimeStep(); OldDelta = FApp::GetFixedDeltaTime();
	FApp::SetUseFixedTimeStep(true); FApp::SetFixedDeltaTime(1.0 / 60.0);
	UGameplayStatics::SetGamePaused(World, false);
}
void UDaichiLink::OnTicked(UWorld* World, ELevelTick, float)     // FWorldDelegates::OnWorldPostActorTick
{
	if (bStepping && World == GetGameInstance()->GetWorld()) bTicked = true;
}
void UDaichiLink::OnFrameEnd()                                   // FCoreDelegates::OnEndFrame
{
	if (!bStepping || !bTicked) return;                          // the message came after this frame's tick: wait for the next
	bStepping = false;
	if (bHeld || bGameHadPaused) UGameplayStatics::SetGamePaused(GetGameInstance()->GetWorld(), true);   // Play may have come mid-step
	FApp::SetUseFixedTimeStep(bOldFixed); FApp::SetFixedDeltaTime(OldDelta);
}

void UDaichiLink::ApplyScale() { if (UWorld* W = GetGameInstance()->GetWorld()) W->GetWorldSettings()->DemoPlayTimeDilation = Scale; }

void UDaichiLink::OnWorld(UWorld*)                               // a new level: it starts unpaused, at normal speed
{
	bHeld = false; bGameHadPaused = false;
	if (bStepping) bTicked = true;                               // the step ends with this frame
	ApplyScale();
	if (bWanted) Hold(true);
	SendStatus();
}
```

`Deinitialize()` takes every handler off again (`Remove`, `FTSTicker::RemoveTicker`) and closes the socket.

How the agent's code looks (`Source/MyGameDaichi/Boss.cpp`):

```cpp
static FDaichiScenario Boss(TEXT("boss"), [](FDaichiRun& D)
{
	D.Open(TEXT("/Game/Maps/Arena"));
	D.Until(TEXT("the hero is in"), [&D] { return D.Pawn<AHero>() != nullptr; });
	D.Do([&D] { D.Pawn<AHero>()->SetHealth(D.Number(TEXT("hp"), 100)); });
	D.Chapter(TEXT("final-slam"));
	D.Tap(TEXT("StartButton"));
});
static FDaichiAction Loot(TEXT("boss:loot-drop"), [](FDaichiCall& C) { ALootBox::Drop(C.World()); C.Done(TEXT("Dropped a loot box.")); });
```

`FDaichiScenario` and `FDaichiAction` add themselves to a list in their constructor. `FDaichiRun` lives as long as the run, so steps may keep `&D`. The run holds its Game Instance, not a World: worlds change.
Blueprint-only Scenarios (an actor with a `Run` event) come later, if anyone needs them.

## 6. Scene view

**On disk:** a level is a binary `.umap`. With One File Per Actor (default with World Partition) each actor is its own binary file with a coded name [doc]. Only Unreal's editor writes them. Daichi never does.

| Level | How | From |
|---|---|---|
| 1 picture + list | `tree`: `TActorIterator<AActor>`, id = path name, name = `GetActorNameOrLabel()`, parent = attach parent; `rects`: `GetComponentsBoundingBox` corners through `ProjectWorldLocationToScreen`, only for the 200 nearest, 5× a second | the running game (add-on) |
| 2 click + read | `pick`: widgets first, then `GetHitResultAtScreenPosition`; `props`: walk `TFieldIterator<FProperty>` with `CPF_Edit`, values by `ExportTextItem_Direct` [doc] | the running game |
| 3 change + save | an **editor**: `FScopedTransaction`, `Modify()`, `ImportText_Direct`, `PostEditChangeProperty`; save with `ULevelEditorSubsystem::SaveCurrentLevel()` [doc] | the editor (`DaichiEditor` module) |
| 4 move | same, on the actor's transform | the editor |
| 5 open alone | `ULevelEditorSubsystem::LoadLevel` [doc]; picture from `-EditorPixelStreamingStartOnLaunch=true` with the level viewport [doc, experimental]; camera by `UUnrealEditorSubsystem::SetLevelViewportCameraInfo` [doc] | the editor |

- **First: levels 1 and 2** from the running game. Cheap, and enough for "click a thing, ask the agent to change it".
- Levels 3–5 need a second runner mode that starts the full editor, and `Plugins/Daichi` gets a module `DaichiEditor` of type `Editor`. Undo is Unreal's own; Daichi sends undo and redo to it.
- **Why not Remote Control or MCP for this?** Both could do it (Remote Control is Beta over HTTP with transactions [doc]; MCP is experimental). Our own module speaks the messages we already have and doesn't change with each engine version. Agents still use MCP.
- **World Partition:** `GetAllLevelActors` returns only *loaded* actors [doc]. The list says "part of the world is not loaded".
- **The user's own editor is open:** never start a second editor on the project. The runner writes `.daichi/local/unreal/editor.json` `{port, key}`; the plugin in the open editor finds it and connects. The hidden game (`-game`) beside an open editor is how Unreal's own "Standalone Game" works [think], T15.

## 7. Everything an agent and a user can do

1. **Empty folder.** The agent can't click Epic's project wizard. It writes `<Name>.uproject`, `Source/<Name>.Target.cs`, `<Name>Editor.Target.cs`, one module, `Config/DefaultEngine.ini`, compiles, then makes the first map through the editor. Epic says not to copy a template folder by hand: it misses shared content and renaming breaks its Blueprints [doc]. T16.
2. **Existing game.** Daichi finds the `.uproject`, offers the run command, and says what it would add (section 5.1). Nothing is added until Play or the agent needs it.
3. **Languages.** C++ and Blueprints both work in Play. Verse isn't supported. AngelScript and other forks: picture only.
4. **User's editor open too.** Play uses what is **saved**. Unsaved work in the editor doesn't show; the guide says "save all first". Compiling while an editor with Live Coding is open may be refused [think], T15.
5. **Engine missing or another version.** Daichi says "This game needs Unreal 5.9" and where to set the folder. Files saved by a newer engine can't go back [think], so never start another version by itself.
6. **First open.** Minutes to an hour of shader work. The page's note and the console's lines show it. T2.
7. **Code change while playing.** Nothing updates live. Compile, then Restart. Blueprint and level changes: save, then Restart. Tuning changes are live. Live Coding works in the editor only.
8. **Doesn't compile:** the old game keeps running; errors are in the agent's terminal. **Crash at start:** error with the last lines. **Hang:** after 10 s "it is stuck or loading something big". [ran]
9. **Agent changes a level the user looks at.** In Play nothing moves until Restart. In Scene view levels 3–5 the editor sends a new `tree`.
10. **Several agents in one game.** Binary files can't be merged: two agents must not edit the same Blueprint or map. One File Per Actor helps for levels. One MCP server takes one call at a time. **Several games:** each has its port; memory is the limit.
11. **Agent looks by itself.** `?session=agent` (4.19).
12. **Renamed or deleted Scenario, config, scene.** The JSON is gone from the list at once; the compiled code stays until the next build. A pick of a missing id says so.
13. **Slow load, early pick.** Waits in the runner. [ran]
14. **Engine object late or twice.** The engine makes the add-on with each Game Instance and ends it with it [doc]. Play In Editor with two players makes two: only the first connects.
15. **Pick, pick another, pick the same.** Always a new process for the last pick; with quick jump the running steps are dropped.
16. **Throws, hangs, missing id.** Table in 4.8. Unreal C++ normally runs without exceptions [think]; a bad pointer is a crash of the game process only.
17. **Save, server, random.** Scenario writes or deletes its save slot; server: a second `run` command, address in a tuning file; random: games use `FMath::Rand` or `FRandomStream`; `-Deterministic` fixes the seed [doc].
18. **Pause during loading, cutscene, popup, physics, sound.** Table in 4.6; T4 fills the open rows.
19. **Game's own pause, speed, fixed step.** Kept apart (4.6). Its own fixed step is saved and put back after `step`.
20. **Config read each frame, at boot, in a list; 60 drags a second.** 4.12.
21. **Drag while the agent edits the same file; undo; reset.** As today, handled in Daichi.
22. **Action of 10 s, failing, or changing level.** Under 30 s fine; a longer one answers at once and reports through the console. Failing: `ok:false` with the reason.
23. **Several screens, turned, safe areas, dense.** 4.4. Default one screen.
24. **Touch, keys, gamepad, held mouse, text, sound after a click.** 4.3. Sound: the page starts it muted if the browser refuses, and unmutes at the first press. Autoplay is allowed by the frame.
25. **Hidden and back.** Paused; the stream stays connected. T17: does it survive an hour hidden?
26. **Daichi restarts / the game restarts.** 4.15.
27. **Picture, clip, strip.** 4.16, 4.17.
28. **Side by side.** 4.18.
29. **Multiplayer, server, login.** `-game` with an address joins a server: `UnrealEditor <proj> 127.0.0.1:7777 -game` [doc]. A second player is a second session. Pause is refused on a client.
30. **Release.** Section 8, proof in 5.1 and T14.
31. **Daichi uninstalled.** The project opens, runs and builds: the plugins are ordinary source in the project. Without `DAICHI_GAME` the link isn't even created.

**Special to Unreal:**
32. **Memory runs out.** The system may end the game; shown as a crash with the signal's name.
33. **Two graphics cards.** The encoder and the game probably use the same card [think]; `-graphicsadapter=<n>` picks one [doc: listed]. T8.
34. **A stream helper on another port.** Streaming listens on 127.0.0.1 only, and the runner refuses pages of other websites and add-ons without the key. [ran]

## 8. The other tabs

| Tab | What differs |
|---|---|
| Animation, characters | Daichi's 2D rig doesn't play in Unreal. Agents use Skeletal Meshes, Control Rig, Sequencer in Unreal's editor. Imported 3D files show as files |
| Feel | Camera shakes, Niagara, time dilation, haptics are Unreal assets. Numbers in a tuning file; each effect registered as a Moment so the user can replay it |
| UI | UMG through MCP. Daichi's `.screen.json` isn't used. The mock-ups and rules in Design still apply |
| Sound | Files go to `Content/` by import (`ImportFile` tools, `bSave` is off by default [doc]). MetaSounds for made sounds |
| Assets | Sources (PNG, WAV, FBX, glTF) live in `Art/` beside `Content/`; `.uasset` files show a name only. Study can already open `.pak` files (`crates/intake/src/app/unreal.rs`) |
| Code | Works. Skip `Binaries`, `Intermediate`, `Saved`, `DerivedDataCache`: `Intermediate` has huge generated files, and `Saved` has **copies of tuning files** that would show twice |
| Build, release | `RunUAT BuildCookRun -project=<proj> -clientconfig=Shipping -build -cook -stage -package` [doc: the parts are on two pages], plus `-platform=Win64\|Linux\|Mac\|Android\|IOS\|Wasm -archive -archivedirectory=<dir>` [think], T18. Android and iOS come from Unreal itself, not Capacitor |
| Web build | 5.9, experimental. Epic: first Shipping build about 15 minutes, `.wasm` 140 MB, 26 MB compressed, no save after reload in some builds. Good for a link to share, never for the work loop. In Daichi's frame it needs isolation: works in the desktop app's webview, not in the browser version [ran]; WebGPU inside the webview is T19 |
| Studio | Movie Render Queue for store clips; Play's recorder for quick ones |
| Testing | Automation tests (4.19). Test ladder: compile, tests, one Scenario |
| Retention | later: the add-on would send `retention` events; nothing in the first steps |
| Releases | no change |

**Money and licence, for the owner:** games pay Epic after $1M per product, not Daichi. Daichi ships no Unreal code: it starts the user's own copy and talks to it. The plugin is our code. Epic's stream packages are MIT. Seats are per person, and the user answers for agents working for them
[second-hand]. **Have the real licence text read by a person before announcing Unreal support.**

## 9. What the agent is told (`daichi-engine` skill for Unreal)

```md
---
name: daichi-engine
description: How this Unreal game is laid out, run, looked at and connected to Daichi. Read it before changing the game.
---
This game is made with Unreal Engine 5. Daichi shows it in Play by running it hidden and streaming its picture.

## Where things are
- `<Name>.uproject` – the project. `EngineAssociation` is the engine version. Don't change it.
- `Source/<Name>/` – the game's C++. `Source/<Name>Daichi/` – Scenario, Action, Moment and watch code. Never in the release.
- `Content/` – levels, Blueprints, screens, materials, sounds: `.umap` and `.uasset`. Binary: never edit, copy, rename or move them as files.
- `Content/Tuning/<id>.tuning.json` – numbers a person may want to change.
- `Config/*.ini` – settings. `Plugins/Daichi/`, `.daichi/unreal/` – Daichi's. They are replaced; don't edit.
- Don't read or commit `Binaries/`, `Intermediate/`, `Saved/`, `DerivedDataCache/`.

## Two ways to make things
- **C++ and text files:** edit as usual, then compile.
- **Everything in `Content/`:** through a running Unreal editor. With 5.9 use Unreal MCP (plugins `ModelContextProtocol` and `AllToolsets`).
  Start your own editor with `-ModelContextProtocolPort=<free port>` so it doesn't clash with the person's, and put that port in your MCP settings.
  Start with `list_toolsets`, then `describe_toolsets`. Calls run one at a time; split long work.
  Or run Python in the editor; group changes in `unreal.ScopedEditorTransaction`. Python never runs in the game itself.
- **One editor per project.** If the person has it open, work through theirs or ask. Two agents never edit the same Blueprint or map.
- **Save after every change.** Play reads the saved files. What isn't saved doesn't show.

## Run and look
- Play runs `run.client` in `.daichi/project.json`. First start can take many minutes while shaders compile. Read the console before calling it broken.
- Your own look: open `http://localhost:<port>/?session=agent` in your browser. **Always with `session=agent`**: without it you restart the person's game.
- After C++ changes: compile, then Restart. After Blueprint, level or screen changes: save, then Restart. Tuning files change live.
- Crash: the console shows the last lines.
- Tests: `UnrealEditor-Cmd <Name>.uproject -ExecCmds="Automation RunTest <name>;Quit" -Unattended -ReportExportPath=<dir>`.

## Numbers
- Read tuning values where they are used: `UTuning::Number("hero", "/jump/height", 420)`, or the Blueprint node of the same name.
- A value copied in `BeginPlay` doesn't change live. Bind `OnChanged`, or mark the knob `apply: "restart"`.
- The files ship with the game through `DirectoriesToAlwaysStageAsUFS` in `Config/DefaultGame.ini`. Keep that line.

## Scenarios, Actions, Events, Moments
- Write the words in `.daichi/scenarios/<group>/<id>.scenario.json` and the code in `Source/<Name>Daichi/` under the same id. Compile after adding one.
- A Scenario is a list of steps: `Open` a map, `Until` something is true, `Do`, `Tap`, `Press`, `Chapter`. Don't loop or sleep inside a step: the game freezes.
- It is the real game at that moment. When the steps end the player has the controls.
- Starting fresh restarts the whole game and is slow. Prefer `"quickJump": true`, and begin with the game's own "new game" so nothing old stays:
  the Game Instance, its subsystems and saves are kept between levels.
- Give `Number("hp", 100)` the same default as the JSON.
- Classes used from `<Name>Daichi` need `<NAME>_API` in the game's header, or linking fails.
- An Event is the action `<scenario>:<key>`. Answer an action once, within 30 seconds; after a level change, answer when the new level is up.
- Register each big effect as a Moment so the person can replay it.

## Traps
- The game's code never names Daichi. Only `Source/<Name>Daichi/` does.
- Keep `UPROPERTY()` on every pointer to an engine object, or it can vanish and crash the game.
- Menus go inside a `SafeZone` widget, so Devices can show notches.
- Keep first levels small: every new material compiles shaders on each PC.
- The `AllToolsets` plugin is for the editor only. Its line in the `.uproject` needs `"TargetAllowList": ["Editor"]`; switching on the MCP server may add it without.
```

Lines about Daichi's add-on hold once steps 3–5 are built; ship each with its step. Add after the tests: what keeps moving on pause (T4), held mouse (T6), how soft small text looks (T1).

## 10. Changes in Daichi, file by file

`engines::all()` and packs are the README's proposal; the paths under `engines/` don't exist yet.

| File | Change |
|---|---|
| **new** `runtime/src/unreal/{play.mjs,page.ts,page.html}` | section 5.2, 5.3. Imports `core/link.ts` and `core/capture.ts`, changes neither |
| **new** `runtime/unreal/Plugins/{Daichi,Tuning}/` | the C++ |
| `runtime/package.json`, `runtime/scripts/build-lint.ts` | the four packages as dev dependencies; two more bundles, made like `link-vite.js` |
| **new** `crates/engine/src/engines/unreal.rs` | the pack: detect `.uproject`, run command, folders, guide, files; copies the runner and the plugins (`include_str!`, as `anim_tool.rs` does) and refreshes them |
| `crates/project/src/config.rs`, `init.rs` | `Engine::Unreal`; `detect_engine` looks for a `.uproject` **only after** Phaser and Three were not found. Then `npm run gen:types` |
| `crates/cli/src/main.rs` (engine names), `apps/web/src/app/Welcome.tsx` (`engineLabel`), `areas/settings/Project.tsx` | the name "Unreal" |
| `crates/core/src/daemon/procs.rs` `start_proc` | for a pack with its own runner: build the command, treat its port as movable (`PORT` is enough; don't call `on_port`, which adds Vite's flags) |
| `crates/index/src/scan.rs` `SKIP_DIRS`, `crates/core/src/daemon/project.rs` `UNWATCHED`, `crates/project/src/content.rs` `NOT_OWNED` | add the pack's folders. `Build/` stays visible (names are matched exactly; only `build` is skipped) |
| `crates/index/src/code.rs`, `crates/engine/src/{scenarios,actions}.rs` | shared part: list `.scenario.json`, `.action.json` |
| `crates/engine/src/configs.rs` `file_of` | new tuning files go to the pack's folder, here `Content/Tuning` |
| **new** `crates/build/src/builder/unreal.rs` + one line in `all()` in `builder.rs` | `RunUAT` steps |
| `sections/daichi-skill.md` | one line: Unreal games play streamed, Restart restarts the game |

**Why Phaser can't be affected:** no Phaser file, no existing message and no shared runtime file is changed. The new branch in `start_proc` runs only for a project whose engine is Unreal. `detect_engine` answers the same for every
`package.json` with `phaser` or `three`. Folder names are added to skip lists only for Unreal projects; `Saved` or `Binaries` could be real folders in a web game.

## 11. Steps

**Step 0 (owner).** Install Unreal 5.9 on one PC and accept its licence. Then an agent runs T1–T3 with Epic's Third Person C++ template.

1. **A real Unreal game in Play. No change in Daichi.** Put `play.mjs`, `page.html`, `page.bundle.js` in the game's `.daichi/unreal/`, enable the `PixelStreaming2` plugin, set `run.client` (4.1). *See it:* Play shows the game on a phone frame; walk with the keys, turn the frame,
   press Restart, end the game's process by hand and read "The game crashed". Then measure T2, T5, T8, T9.
   Until step 2 Daichi also watches `Intermediate/` and `Saved/`, so expect it to be slow on big projects.
2. **Daichi knows Unreal.** `Engine::Unreal`, the pack, skipped folders, engine folder setting, movable port, the guide. *See it:* open an Unreal project: right name, right command, no `Saved/` copies in Configs.
3. **The add-on, first half:** link, pause, step, speed, safe area, speed numbers, mouse hold. *See it:* T4 filled in.
4. **Configs live:** `Plugins/Tuning`, `patch`, `reload`, watches. *See it:* drag "jump height" while jumping; Reset; T12.
5. **Scenarios, Events, Actions, Moments:** JSON listing (shared), C++ API, toolkit. *See it:* the "Boss" Scenario opens fresh and as a quick jump; an Event with an input works; T10, T11.
6. **Release:** builder and proof. *See it:* T14, T18.
7. **Scene view 1 and 2.** *See it:* click a crate in the game, read its settings, ask the agent to change it.
8. **Only if people use it:** editor mode (Scene view 3–5), Play In Editor as a faster restart, frame strip, web build as a second run entry.

After step 1 stop and decide with the owner whether 2–8 are worth it.

**Tests that settle the open points** (Third Person template, C++, 5.9):

| | Do | Settles |
|---|---|---|
| T1 | Run step 1 with the 5.8 stream packages. Check: picture comes; mouse, touch, keys and gamepad move the hero; `stat unit` size follows the frame, with and without `-AllowPixelStreamingCommands`; log the time from click to picture with a script that flips a full-screen colour on click. Later: the add-on reaches `ws://127.0.0.1:PORT/addon?…&key=…` | stream, input, size, delay, socket |
| T2 | Time from process start to first picture: first ever, second, after a C++ change, after deleting the cache. Three runs each | restart rule in 4.7 |
| T3 | On Windows and Linux: do log lines reach the runner with `-stdout`, from `UnrealEditor` and `UnrealEditor-Cmd`? Delete the compiled module and start: does it quit or wait? | console, start errors |
| T4 | A map with one of each: ticking actor, world timer, Game Instance timer, `Delay`, falling box, walking hero, Niagara, UMG animation, sound, UI sound, Media Player, a material with Time. Each writes a counter to the log each frame. Pause 3 s, step 5, speed 0.25. Do it with `SetGamePaused`, then with `UWorld::SetShouldTick(false)`. Repeat with the game paused by itself first | the table in 4.6 |
| T5 | Linux: with a second editor open, `ps -eo pid,pgid,cmd` for `zenserver` before, during and after Stop | shared helper |
| T6 | First Person template: look around in the frame, press Escape, open a text box and type | held mouse, text |
| T7 | `SetCustomSafeZone(FMargin(0.1))`, then `FMargin(47)`: which one moves a `SafeZone` widget as expected? With and without `-FeatureLevelES31` | safe area units |
| T8 | One, two, three games at once: memory, graphics memory, frames per second; `-graphicsadapter=1` | how many screens |
| T9 | Listen and record the system's sound output while the stream plays; try the two fixes | double sound |
| T10 | A chapter at 8× and at 1×: same place? | chapters |
| T11 | `Tap` on an actor, a UMG button and a button inside a scroll box, at two frame sizes | tap |
| T12 | Packaged Development and Shipping: is a tuning value read from the `.pak`? | staging |
| T13 | `capture` from the game: right size, UI included, no file written to disk | sharp pictures |
| T14 | Package Shipping; the two searches of 5.1; the game starts without Daichi's folders | clean release |
| T15 | Editor open, then Play; then compile with Live Coding on and off | both at once |
| T16 | Agent makes a project from nothing with text files, compiles, makes a map through MCP | new game |
| T17 | Hide Play for an hour, come back | long hidden |
| T18 | `RunUAT` with the full line for this system, then Android | builder |
| T19 | Web build in the desktop app, in the webview: picture? `navigator.gpu.requestAdapter()`? | web build in Play |
| T20 | Read the released `EditorToolset` tools: is there one to start and stop play, and one to save all? | guide |

## 12. Risks and open questions

1. **Nothing here has met a real Unreal.** The C++ was not compiled. Step 1 is the test, and it is small.
2. **Restart time.** If it is 30–60 s, picking Scenarios feels slow. Ways out: quick jump, a spare game waiting, Play In Editor.
3. **Pause may leave menus and effects moving** (T4).
4. **Experimental parts:** Unreal MCP and the web build are marked experimental by Epic and will change. Play depends on neither. Pixel Streaming 2 replaces the older plugin.
5. **5.9 has no stream packages of its own yet.** We pin the 5.8 ones; the two sides exchange a protocol version when they connect. T1.
6. **Unreal MCP has no password.** Any program on the PC can use it while the editor is open. Tell the user once; it is Epic's default.
7. **Weight.** Downloads of tens of GB, 32 GB memory. Many of Daichi's users can't run it.
8. **Mac:** picture needs an Apple M chip for hardware encoding [doc]; nothing else was looked at. Consoles: not covered.
9. **Not read:** Epic's licence and its news page (refuses automated reading); one community guide for the web build (no readable text). No engine source.
10. **Not tried:** the stream inside Electron's webview (only isolation was tried there); hardware encoding; gamepad.

## 13. What I need from the shared part

1. **"The page is the link client" as a third way for native engines.** A runner (Node) starts the game and serves a page; the page uses today's `Link`. Then `DAICHI_LINK`, `restart`, `view: window` and `view: frames` aren't needed for Play here.
   Everything in `play.mjs` except the streaming is engine-neutral; Unity and Godot may want it.
2. **Where an engine is installed:** one setting per PC, engine and version (like `harnessPaths` in `crates/engine/src/settings.rs`), used by the pack for run, compile and build. All native engines need it.
3. **Packs name their folders to skip**, for the index, the watcher and the content finder; and the folder for new tuning files.
4. **Packs may say a run command takes its port from `PORT`**, so Daichi can move it. Today only Vite can move.
5. **A frame strip from `pause` + `step` + `capture`**, for every engine that isn't a web page (4.17).
6. **A pack may say how many copies at once are sensible**; Devices starts with that many (Unreal: 1).
7. `can` as proposed. The page sends a first `hello` without the add-on, then the add-on's own replaces it, so `can` must be allowed to change.

**Corrections to the README (23 December):**
- Line 67: true that no `Origin` is allowed, but an `Origin` that isn't `http(s)://localhost` or the same host is refused (`crates/core/src/server.rs:1111-1147`). A native socket library that sends a bare host as `Origin` gets 403.
- Line 178: `DAICHI_LINK` only for "runs that aren't pages" leaves out a native game shown as a page. With point 1 it isn't needed there. Line 170's "web engines; web exports" should name them too.
