# Unity 6 in Daichi

23 December 2026 · a plan for later. Builds on [README.md](README.md).

**Unity was not installed or run for this plan.** It needs an account, a licence and accepted terms. Every engine fact below comes from reading. Section 12 has one test for each thing that reading can't settle.

> **Read [pattern.md](pattern.md) first; it wins.** What this plan found out about the engine stands. How it joins Daichi (its own clock and
> client files, `Engine::…` in Rust, `can` in `hello`) is replaced by an engine pack and the kit: pattern, section 9.
>
> **What is built** is in [refactor.md](refactor.md), "Phases 15 and 16": facts and a guide in `engines/unity/`, nothing that touches a running game. An engine joins as section 3 there says, so sections 5, 9 and 10 here
> are wrong about files and names in Daichi (`crates/engine/src/engines/`, `daichi content add`), not about the engine.

## 1. In short

- A Unity game plays in **Unity's own window**, not inside Daichi. Daichi's panels work beside it: Scenarios, Actions, Configs, pause, step, speed, console, pictures.
- The user needs Unity installed, signed in, with their own licence, and the game open in Unity. Daichi opens it for them.
- Play talks to Unity through **Unity's official command line tool**. Unity's terms name it as the way agents may use Unity.
- **Some of this needs a yes from Unity first.** Section 3 has the short list of questions. Please send them before step 2.
- Won't work at first: the game inside Daichi's frame, several phone screens at once, old and new side by side, notches picked from Daichi, tapping for the player in games on Unity's old input system.
- Building scenes: agents do it in Unity with Unity's own commands. Daichi shows the list and a picture first; editing later.
- Hard part: medium to large. The risk is the terms and Unity's speed at reloading code, not the panels.

## 2. What we checked

Short names for links: **U** = `https://docs.unity3d.com/6000.7/Documentation` (forwards to docs.unity.com), **P** = `https://docs.unity3d.com/Packages/com.unity.pipeline@1.2/manual`, **C** = `https://docs.unity.com/en-us/unity-cli`, **S** =
`https://github.com/Unity-Technologies/UnityCsReference` at tag `6000.7.1f1`. All read on 23 December 2026. [doc] = official page or Unity's published source. [think] = own knowledge; always has a test (T-number, section 12).

| Fact | How sure | Where |
|---|---|---|
| Newest long-support version is `6000.7.1f1`, 17 Dec 2026. `6000.3.31f1` and `6000.0.85f2` are also long-support. 7000 is beta | [doc] | `services.api.unity.com/unity/editor/release/v1/releases` |
| Unity CLI 1.3.0, 3 Dec 2026. Windows 10 21H1+, macOS 14+, Linux with glibc 2.31+ | [doc] | C`/release-notes/2026` |
| `com.unity.pipeline` 1.2.0, 18 Dec 2026, needs Unity 6000.0+. Its licence is Unity's Terms of Service | [doc] | `packages.unity.com/com.unity.pipeline` |
| The package runs a server inside the open Editor, on `127.0.0.1`, ports 7800–7849, with a token in `Library/Pipeline/.unity-pipeline-port`. The CLI is its client | [doc] | P`/connectivity.html` |
| It refuses requests that carry an `Origin` header (web pages) | [doc] | same |
| Commands run **one at a time**. A few built-in ones, such as `editor status`, don't wait in the line. No documented way to make our own command skip it | [doc] | P`/connectivity.html`, P`/command-attributes-reference.html` |
| Our own command is a static C# method with `[CliGroupCommand]`. `MainThreadRequired = false` lets it answer while Unity's main thread is busy | [doc] | P`/declare-a-command.html` |
| The token and server survive a code reload; `unity command` waits through one | [doc] | P`/connectivity.html` |
| `unity shell --protocol ndjson` keeps one CLI process alive and takes one JSON line per command, "so automated callers and agents can run many commands in one warm process" | [doc] | C`/release-notes/2026/july` |
| A request there looks like `{"id":"1","argv":["command","…"]}` | community project, not Unity | `github.com/VM233/VMUnityPipeline`, T1 |
| `unity open <path> --until-ready` waits until the Editor takes commands and names the dialog that blocks it (Safe Mode, project upgrade…) | [doc] | C`/release-notes/2026/october` |
| `editor.playmode start` refreshes files, compiles if needed, turns on Run In Background for that session, and fails when code doesn't compile | [doc] | P`/commands/editor-lifecycle-and-observability.html` |
| `editor.playmode pause` is a **toggle**. There is no step command | [doc] | same |
| Simulated input is **held back while the Game view has no focus**; `editor focus` gives it back, until the user clicks another app | [doc] | same |
| `capture game_view --output-path` saves what the Game view shows, interface included | [doc] | P`/commands/capture.html` |
| In 6000.7, entering Play **does not reload code by default** ("Reload Scene only"). In 6000.0 and 6000.3 it does | [doc] | U`/Manual/configurable-enter-play-mode.html`, same page under `/6000.0/` and `/6000.3/` |
| Without that reload, static variables keep their values between Plays | [doc] | U`/Manual/domain-reloading.html` |
| `EditorApplication.isPaused` (read and write), `EditorApplication.Step()` ("as if you pressed the Step button"; `isPaused` is then true) | [doc] | U`/ScriptReference/EditorApplication-isPaused.html`, `EditorApplication.Step.html` |
| `EditorApplication.update` runs at the Editor's own rate, not the game's | [doc] | U`/ScriptReference/EditorApplication-update.html` |
| `EditorUtility.audioMasterMute` is public and is what the Game view's mute button sets. It has no documentation page | [doc] source only | S `Editor/Mono/EditorUtility.bindings.cs`, `GameView.cs` |
| `PlayModeWindow.SetCustomRenderingResolution(w, h, name)` sets the Game view's size. Choosing a Simulator device has no public call (`SimulatorWindow` is internal) | [doc] | S `Editor/Mono/PlayModeView/PlayModeWindow.cs`, `Modules/DeviceSimulatorEditor/SimulatorWindow.cs` |
| `EditorSceneManager.playModeStartScene` makes Play start from a given scene instead of the open one | [doc] | U`/ScriptReference/SceneManagement.EditorSceneManager-playModeStartScene.html` |
| `SessionState` keeps values through a code reload, until Unity quits | [doc] | U`/ScriptReference/SessionState.html` |
| `JsonUtility.FromJsonOverwrite` writes JSON into an existing object; missing fields stay | [doc] | U`/ScriptReference/JsonUtility.FromJsonOverwrite.html` |
| Code in an asmdef can't use code in `Assembly-CSharp`. The predefined assemblies can use every auto-referenced asmdef | [doc] | U`/Manual/assembly-definitions-referencing.html` |
| Safe Mode runs none of the project's code | [doc] | U`/Manual/SafeMode.html` |
| At most three Editors at once per seat | [doc] | Editor Software Terms 2.8, `unity.com/legal/editor-terms-of-service/software` |
| `-nographics` starts no graphics device, so it can't draw | [doc] | U`/Manual/EditorCommandLineArguments.html` |
| `-parentHWND` puts a **built** Windows game inside another program's window | [doc] | U`/Manual/PlayerCommandLineArguments.html` |

Two pages disagree on input: `runtime simulate_pointer` says it "reaches the app in Play Mode without focus"; the lifecycle page says simulated input is held back while `Application.isFocused` is false. This plan follows the stricter one (T6).

## 3. Unity's terms, and how games are made

### What the terms allow
I am not a lawyer; this is a plain reading. Terms of Service and Editor Software Terms, both updated 16 November 2026.

- **17.2(ff)** forbids using Unity through any AI agent, command line tool, MCP server or other automated caller, unless it is "Authorized Agentic Access".
- **Section 26** says what that is: access through an interface Unity runs or names, "including the Unity command line interface"; agents "that you operate are authorized for access through the Unity command line interface"; and
  within Unity's technical, rate, scope and sign-in rules. Unity can take it back at any time.
- **17.2(gg)** forbids making, giving out or using a plugin or integration without "Unity's prior written authorization, including through any … Documentation or Policies".
- The Core Standards page says they cover all third-party AI tools, and that packages must be signed.

| Design | Reading |
|---|---|
| The user's agent runs `unity command …` or `unity mcp` on the user's PC and licence | Looks allowed: section 26 names it |
| Our own `[CliGroupCommand]` in the user's project, called through the CLI | Looks allowed: Unity documents it. Whether **Daichi** may hand it out is (gg): ask |
| Daichi's app calls the CLI for a person who pressed Play, many times a second | Unclear: "rate" rules aren't published. Ask |
| Daichi calls the local HTTP server without the CLI | Unclear. Unity's pages describe it ("a custom UI can also speak the protocol directly"), but the terms name the CLI. Ask |
| A WebSocket from the game or Editor to Daichi (the shared part's `DAICHI_LINK`) | Unclear, leaning no while it carries agents' requests. Ask |
| Pictures of the Editor shown inside Daichi | Unclear. Ask |
| Agents reaching the Editor by a home-made socket or a third-party server | Looks not allowed |
| Daichi running Editors for users in a cloud; Unity Personal on a build server | Not allowed (Software Terms 2.1, 2.5) |

Older news says Unity's support account wrote on Reddit in July 2026 that local use is fine. That is second-hand and from before the November text, so it isn't used here. Unity's forum thread on it refuses automated reading; a
person should read it: `discussions.unity.com/t/1724661`.

**So this plan uses only the CLI.** If Unity says yes to a direct link, Play gets faster and simpler; section 4 says what changes.

### Questions for the owner to send Unity
> We make a desktop app where people build games with AI agents of their choice, on their own PC, with their own Unity licence and account.
> 1. May our app call the Unity CLI for the user (start Play mode, send commands, read results), including several short calls a second while they play? Is there a rate limit?
> 2. Do agents that our user runs inside our app count as agents "that you operate" under section 26?
> 3. May we give users a small set of Editor-only C# files with `[CliGroupCommand]` commands, added to their project when they say yes? Is the documentation enough authorization under 17.2(gg), or do we need it in writing? Must it
> be signed?
> 4. May our app call the Pipeline package's local HTTP server directly instead of starting the CLI?
> 5. May an Editor script in the user's project hold a local WebSocket to our app during Play mode?
> 6. May we show pictures from `capture game_view` and `capture scene_view` inside our app?
> 7. Do Multiplayer Play Mode's extra players count toward the three-Editor limit?

### Kinds of Unity project
| Kind | Supported | How Daichi knows |
|---|---|---|
| Unity 6000.3 or 6000.7, 2D or 3D, URP | first | `ProjectSettings/ProjectVersion.txt` starts `m_EditorVersion: 6000.` and `Assets/` exists |
| Unity 6000.0 | same code, tested second | same |
| New Input System, or both | first; `tap` and `press` work | `Packages/manifest.json` has `com.unity.inputsystem` |
| Only the old Input Manager | Play works; `tap` and `press` say they can't | not listed there |
| Built-in render pipeline | Play works the same | nothing to detect |
| 2022 or older | no: the Pipeline package needs 6000.0. Daichi says so | version |
| DOTS/Entities, HDRP, XR | Play works; Scene lists show normal objects only | not detected |
| Game in a subfolder | the folder opened in Daichi must be the one with `Assets/` | as above |

`package.json` in a Unity game means nothing here: check for Unity **before** `package.json`.

## 4. Play, piece by piece

### Which way to play
| Way | Time from edit to playing | Windows, macOS, Linux | What the user sees | Use |
|---|---|---|---|---|
| **Play mode in the open Editor** | compile plus reload, seconds; much less when no code changed [think] T2 | all three, the same | the game in Unity's Game view | **Play in Daichi** |
| Development build of a desktop game | a build, usually minutes [think] | per system; the runtime server is experimental | a window of its own | later, to test the real thing |
| Web build in Daichi's frame | minutes; IL2CPP to WebAssembly [think] | all three | inside Daichi, like today | sharing and phones, from Build |
| `-parentHWND` | as a development build | Windows only | inside Daichi | no: it is a built game, so it loses the fast loop |

Play has `view: "window"` on every system. Daichi shows a card: the game's name, "Playing in Unity", the last picture, a **Show Unity** button (`editor focus`).

### Who talks to whom
```
Daichi's panels ── link.send ──► /link (link.rs, unchanged)
                                   ▲ WebSocket, session "game"
                       the bridge: crates/core/src/daemon/unity.rs (new)
                                   ▼ one process: unity shell --protocol ndjson
                            Unity CLI ──► Pipeline server in the open Editor
                                   ▼
                       daichi sync  (our command, in Assets/Daichi/Editor/Link)
```

- The bridge is a client of Daichi's **own** `/link`, with the project's device token (`daichi_build::devices::link_token`). So the panels and `link.rs` see a normal game. `crates/core/tests/recording.rs` already connects a Rust
  client to `/link` this way.
- It asks: it sends waiting messages and takes waiting answers in one call, `daichi sync --messages '[…]'`.
- How often: 10 times a second while Play shows, 2 when it doesn't, at once when the user does something. Slower if T1 shows more than 5% of a CPU core. Whatever Unity answers to question 1 wins.
- **The line.** When an agent runs a long command (a test run may take minutes), `sync` waits behind it. The bridge then asks `editor status`, which skips the line, and the card says "Unity is busy". Messages keep and arrive
  after. If one CLI process can't send it while `sync` waits (T1), use a second one.
- One bridge per project. It connects to `/link` when the game says `hello` and drops when Play mode ends.
- **If Unity allows a direct socket (question 5)**, `Link.cs` opens `DAICHI_LINK` itself and the bridge only opens the Editor and presses Play. The handlers in `Link.cs` stay as they are. Don't build both.

**Unity must never be a child of Daichi.** `Procs::stop` ends the whole process group and `reap_orphans` ends leftovers of an older daemon (`crates/core/src/daemon/procs.rs`). For Unity that would close the user's Editor with
unsaved work. The bridge starts Unity with `unity open` and **Stop means `editor.playmode stop`**, never a kill. T3 checks that the Editor outlives the bridge.

### Every message
Daichi → game. "In `sync`" means handled on Unity's main thread from the queue.

| Message | Here | Works |
|---|---|---|
| `play` | in `sync`: `EditorApplication.isPaused = false` | yes |
| `pause` | in `sync`: `EditorApplication.isPaused = true` (not the CLI's toggle: two quick clicks would undo each other) | yes |
| `step` | in `sync`: `EditorApplication.Step()` | yes |
| `timescale` | in `sync`: see Speed | yes |
| `scenario` | in `sync`: run it in the game as it is (quick jump) | yes |
| `restart {scenario?, inputs?}` (new) | bridge: `editor.playmode stop`, `daichi prepare`, `editor.playmode start` | yes |
| `restart-scene` | in `sync`: `SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex)` | yes, when the scene is in the build list |
| `action` | in `sync`: call the method; answer `action-done` | yes |
| `patch`, `reload` | in `sync`: see Configs | `.tuning.json` only |
| `moment` | in `sync`: call the game's `[Moment("id")]` method | if the game has one |
| `capture` | bridge: `capture game_view --output-path`, then `capture-shot` | yes |
| `record` | later, Unity's Recorder package | step 8 |
| `mute {on}` (new) | in `sync`: `EditorUtility.audioMasterMute` | yes |
| `screen {width, height}` (new) | in `sync`: `PlayModeWindow.SetCustomRenderingResolution` | yes |
| `safe` | no public call to pick a Simulator device | **no** |
| `take`, `replay` | no | **no** |
| `select`, `focus` | bridge: Scene view steps, section 6 | later |
| `pick` | in `sync`: smallest `rects` entry under the point | later |
| `tool`, `grid`, `drop`, `state`, `edit`, `code-set` | made for Daichi's own scene files | **no** |
| `asset`, `reload-page` | bridge: `asset refresh`; not needed while playing | ignored |
| `retention-new-player` | in `sync`: call the game's `[NewPlayer]` method if it has one | later |

`hello.can` in the first version: `pause, step, speed, restart, scenario, action, config, watch, capture, mute`, plus `moment` when the glue has one.

Game → Daichi: `hello`, `status`, `scenarios`, `scenario-done`, `scenario-trace`, `action-done`, `watch`, `applied`, `log`, `error`, `perf`, `issue` come out of `sync`. `capture-shot`, `capture-failed` are made by the bridge from
files. `tree`, `rects`, `props`, `select` come with Scene view. Not sent: `lint`, `patch`, `code-edit`, `tool`, `command`, `take`, `retention…`, and the recorder's binary chunks (`rec-*`), which can't pass through a command's
JSON.

### Start, ready, stop
**Today:** Daichi runs a dev server, waits for its port, loads the page, waits for `hello`.

**Here**, when the user presses Play:

1. **Is the CLI there?** `unity --version`. Missing: the card says "Install Unity's command line tool" with a link to Unity's page. Daichi installs nothing itself and never accepts terms for the user.
2. **Is the project connected?** `com.unity.pipeline` in `Packages/manifest.json` and `Assets/Daichi/` present. If not, one button, "Connect this game to Daichi", says what it adds, then runs `unity pipeline install` and copies
   our files. Never silently.
3. **Is it open?** `unity pipeline editors --json`: find this `projectPath`. If `safeMode.detected`, stop: "Unity opened in Safe Mode because the code has errors" with the errors, and a "Let the agent fix it" button. Safe Mode
   runs no project code, so nothing else can work.
4. **Not open:** `unity open <root> --until-ready`. The card shows "Unity is opening" or "Unity is importing the game (the first time takes long)". There is no time limit; a **Cancel** only stops waiting. When the CLI names a
   dialog, show its words and buttons as "Unity is asking you something" with **Show Unity**. Daichi doesn't answer dialogs.
5. `unity command editor set_auto_tick --enabled true`, remembering the old value from `editor status` to put back on Stop.
6. `daichi prepare --scenario … --inputs …` (main thread): keeps the Scenario in `SessionState` and sets `EditorSceneManager.playModeStartScene` to the first enabled entry of `EditorBuildSettings.scenes`, keeping the old value.
   Without this, Play starts in whatever scene the user has open.
7. `editor.playmode start --wait`. Without `--wait` it answers "success" while Unity is still compiling, and if that compile fails Unity just stays in Edit mode [doc]. On a failure (exit 6), or edit mode with nothing compiling,
   put `console get --level error` in the card's log, phase `failed`.
8. `sync` until `hello`. Then Play is on. `editor focus` once, because the user asked to play. Windows may refuse to bring Unity forward (`foreground: false` [doc]); the card's **Show Unity** button stays.

`Link.cs` sends `hello` on `PlayModeStateChange.EnteredPlayMode` (the first Editor update in Play mode [doc]), then `scenarios`, `status`, and puts `playModeStartScene` back.

**Stop:** `editor.playmode stop`; auto-tick back; bridge closes the link and ends its CLI process. Unity stays open.

| Goes wrong | Then |
|---|---|
| User presses Unity's own Stop | `sync` reports edit mode: Play in Daichi turns off |
| User presses Unity's own Play while Daichi's Play is off | nothing in the first version; pressing Play in Daichi then attaches ("Already in play mode" is a success [doc]) |
| Editor closed or crashed | exit 12, `EDITOR_NOT_RUNNING`: "Unity was closed", Play turns off |
| `EDITOR_CONNECTION_LOST` | the command may have run [doc]: read state with `sync` before sending anything again |
| `PROJECT_UPGRADE_REQUIRED` (opening an older game in 6000.7 or later [doc]) | say which version the game was made with; never upgrade for the user |
| Unsaved scene in Unity | fine: Unity backs it up when entering Play mode [doc] |

Test: T2, T3.

### The picture
Unity draws in its Game view. The card in Daichi shows a picture (`capture`, below) when Play starts, when a Scenario settles, on pause and step, and on click. Not a stream: each capture stops the main thread and the line. Live
`frames` waits for question 6 and T4. Unity's CLI has a "Live View" for agent apps (release notes, October to December 2026); nothing public was found saying other apps may use it.

**Input:** the user plays in Unity with their own mouse, keys and gamepad; nothing to carry. A key pressed in Daichi's window goes to Daichi.

### Devices, turning, safe areas
- Picking a device sends `screen {width, height}` in real pixels (CSS size × density). Turning swaps them. `SetCustomRenderingResolution` only works on the Game view; in the Simulator view it logs an error [doc source], so check
  `PlayModeWindow.GetViewType()` first and say "Unity is showing its Simulator: pick the phone there".
- `Screen.safeArea` in the Game view is the full screen. Real notches need Unity's Simulator view, picked by hand. Daichi greys Safe area.
- The canvas gets the new size on the next frame. While paused, send a `Step()` after the change so the picture is right (T4).
- Unity's sizes list keeps one entry named `Daichi` and updates it [doc], so it doesn't fill up.

**Mute:** `EditorUtility.audioMasterMute`. It is the same switch as Unity's button, so it stays after Play. Remember the old value and put it back on Stop.

### Pause, step, speed
**Pause** is `EditorApplication.isPaused = true`: Unity stops its player loop. It doesn't touch `Time.timeScale`, so the game's own pause is untouched.

| Thing | While Daichi pauses | Sure |
|---|---|---|
| `Update`, `LateUpdate`, `FixedUpdate`, physics, coroutines, `Awaitable.NextFrameAsync`, Animator, particles, DOTween | stops: all run in the player loop | [think] T5 |
| `WaitForSecondsRealtime` | stops, but its end time is `realtimeSinceStartup`, so it ends at once after a long pause | [doc source] S `WaitForSecondsRealtime.cs` |
| Sound | stops: "pausing the game in the editor" is what `AudioListener.pause` copies | [doc] U`/ScriptReference/AudioListener-pause.html` |
| `VideoPlayer` | unknown | T5 |
| `await Task.Delay` | the timer runs on; the code after it waits for Unity's main thread queue | [think] T5 |
| Threads, sockets, `DateTime.Now`, servers | keep going | [think] |
| `Time.unscaledDeltaTime` on the first frame after | may be one big jump | T5 |
| Our `sync` | keeps working: `EditorApplication.update` isn't the game's loop | [doc] |

**Step** is `EditorApplication.Step()`: one frame, then still paused. One step per Editor update; ten clicks are queued one per update.

**Speed** uses `Time.timeScale`, because it is documented and Animator, particles, physics, coroutines and DOTween follow it. Games use it too, so keep the game's own value apart:

```csharp
static class Speed {
  static float speed = 1, own = 1, wrote = 1;
  public static void Set(float s) { own = Current(); speed = s; Write(); }
  // Each EditorApplication.update while playing: the game changed it itself.
  public static void Tick() { if (Time.timeScale != wrote) { own = Time.timeScale; Write(); } }
  static float Current() => Time.timeScale == wrote ? own : Time.timeScale;
  static void Write() { Time.timeScale = wrote = own * speed; }
  public static void Leave() { speed = 1; Time.timeScale = wrote = own; }
}
```

- The game sets 0 for its pause: `own` is 0, it stays 0. It sets 1 again: Daichi's 0.25× comes back.
- Not slowed: `unscaledDeltaTime`, Animators on `UnscaledTime`, particles with `useUnscaledTime`, DOTween tweens set independent, `WaitForSecondsRealtime` [doc]. Sound keeps its pitch. The Speed menu says "Parts on real time don't
  slow down".
- A game that compares `Time.timeScale == 1` sees our number. Known limit; the agent's guide says so.
- `fixedDeltaTime` is left alone: Unity's page says physics then stays right in game time.
- `timescale` goes to every session today (`GameView.tsx`), which is fine here.

### Start over
Leave Play mode and enter it again. That is Unity's page reload: the scenes load from disk, `DontDestroyOnLoad` objects are gone, `Awake` and `Start` run again. Reloading the first scene from inside would keep those objects, so it
isn't used.

What survives, and must be known:

| Survives | Why | What to do |
|---|---|---|
| Static variables, static event handlers, singletons | no code reload on Play in 6000.7 [doc] | the game resets them, as every Unity game now must: `[AutoStaticsCleanup]` (6000.7), or a `[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]` method |
| Changed ScriptableObjects | they are assets in the Editor | copy with `Instantiate` before changing |
| `PlayerPrefs`, files in `persistentDataPath` | saved for real | a Scenario that needs a new player clears them itself |

Daichi doesn't change the project's Play mode setting. When a Scenario behaves differently the second time, this is the first suspect; the agent's guide says so. Time: T2.

### Scenarios
**The files.** The list comes from `.daichi/scenarios/<group>/<id>.scenario.json` (shared part, 4). The code is C#:

```csharp
// Assets/Daichi/Editor/Scenarios/Boss.cs
using Daichi;
using UnityEngine;

static class Boss {
  [Scenario("boss")]
  static async Awaitable Run(Kit daichi, Inputs inputs) {
    daichi.Step("start", "The boss arena");
    var arena = await daichi.Until(() => Object.FindAnyObjectByType<Arena>(), "the arena");
    arena.StartFight(health: inputs.Number("hp"));
    await daichi.Settled();
  }
  [Scenario("boss.final-slam")]                      // a chapter
  static async Awaitable FinalSlam(Kit daichi, Inputs inputs) { /* … */ }

  [Event("boss:loot-drop")]                          // a button while it runs
  static string LootDrop(Kit daichi, Inputs inputs) => Loot.Drop(inputs.Text("rarity"));
}
```

`.daichi/` is outside `Assets/`, so Unity never compiles it. Code must be under `Assets/`, in an Editor-only place; section 5 says why this one.

**Finding them:** `TypeCache.GetMethodsWithAttribute<ScenarioAttribute>()` [doc]. It is ready as soon as code loads, so there is no 5 s wait for registration. An id in the JSON with no method: `scenario-done {ok:false}` and an
`issue` naming the attribute to add.

**On a fresh start:** `Link.cs` reads the Scenario from `SessionState` on `EnteredPlayMode`, erases it, waits one frame, runs it. The first scene's `Awake` has run; anything that loads later is waited for with `Until`.

**Quick jump:** `play`, then `scenario`, in the running game. As today, give it 8 s; if it throws or runs out, the bridge does `restart` on that Scenario.

**Running one:**

- One run at a time. A new pick cancels the older run's token; its next wait throws `OperationCanceledException`, which is quiet (today's `Superseded`). A run that never waits can't be cancelled; it finishes, then the new one
  starts.
- The token is linked to `Application.exitCancellationToken` [doc], so a run can't go on into edit mode and change the user's scene. This is Unity's worst trap for async code.
- Everything is on the main thread. No `ConfigureAwait(false)`, no `Task.Run`.
- An exception: `scenario-done {ok:false}` plus `error` with the stack. The game stays as it is.
- An endless loop freezes Unity. `sync` needs no main thread, so it should still answer (T1) and say how old the main thread's last tick is. Over 5 s, or no answer at all: "The game has stopped answering". Only the user can end
  Unity, and unsaved scene changes are lost. Daichi says both, and never kills it.
- When `run` ends the player has the controls; nothing is undone.
- `scenario-trace {id, moments, steps}` is sent 1.5 s after it ends, as today (`TRACE_TAIL_MS`).

### The toolkit
Same words, C# names. A frame is `Awaitable.NextFrameAsync(token)`, which stops while paused, as today.

| Today | Here |
|---|---|
| `until` | `Until(() => …, what, seconds = 30)`. Counts `min(Time.unscaledDeltaTime, 0.1)` per frame, so a pause doesn't use up the time. Same error text: `[daichi] still waiting after N s for …` |
| `frames` | `Frames(n)` |
| `settled` | three still frames in a row by `Kit.Busy`. The game's glue sets it, for DOTween: any `DOTween.PlayingTweens()` with `Loops() != -1`. Not set: waits three frames only, like Three.js today |
| `happened` | scenes on their own (`SceneManager.sceneLoaded` → `scene:<name>`). Sounds and effects only when the glue calls `Kit.Note("sound:coin")` |
| `tap` | `Tap(x, y)` in Game view pixels from the bottom left, or `Tap(gameObject)`: a `RectTransform`'s middle, else its renderer's middle through `Camera.main` |
| `press` | `Press(Key.Space)` |
| `step` | `Step(kind, label, details)` |

`tap` and `press` need the **Input System package**: `InputSystem.QueueStateEvent(mouse, new MouseState { position = p }.WithButton(MouseButton.Left))`, one frame, then up; keys with `new KeyboardState(Key.Space)` [doc, Input
System 1.20 and 1.19 pages]. They live in a small assembly of their own that exists only when the package does.

- Focus: the bridge runs `editor focus` before it starts a Scenario the **user** picked. If the user clicks back into Daichi midway, input is held; `Tap` waits up to 2 s for `Application.isFocused`, then fails with "Unity's Game
  view isn't in front". T6 tries a setting that removes this.
- Old Input Manager: no public way to send input (`Input.SimulateTouch` is internal [doc source]). `Tap` and `Press` throw "This game uses Unity's old input: call the game's own method instead".

### Actions and Events
`[GameAction("give-coins")] static string Run(Inputs inputs, Kit daichi)`, in `Assets/Daichi/Editor/Actions/`. The method may return `void`, `string`, `Awaitable`, `Task` or `Task<string>`. Text goes to `action-done.message`. The
app waits 30 s (`ACTION_WAIT`, `handlers.rs`); a longer one keeps running and its answer comes late, as today. An action that loads a scene is safe: it lives in the Editor, not on an object. Two actions may overlap, as today.
`needsGame: false` (run without the game) isn't in the first version.

### Configs
The files are `Assets/Resources/Tuning/<id>.tuning.json`. Daichi already finds `*.tuning.json` anywhere in the game except `node_modules`, `dist`, `public` and `.daichi` (`classify`, `crates/project/src/content.rs`), so
listing and saving work. Unity makes a `.meta` beside each; commit it.

Why `Resources`: it loads the same on every platform. Files in `StreamingAssets` can't be read directly on Android and web [doc].

The game reads them with one small file that **ships with the game**:

```csharp
// Assets/Scripts/Tuning/Tuning.cs — part of this game
using System; using System.Collections.Generic; using UnityEngine;

public static class Tuning {
  static readonly Dictionary<string, object> files = new();
  public static T Get<T>(string id) where T : class, new() {
    if (files.TryGetValue(id, out var known)) return ((File<T>)known).values;
    var file = new File<T>();
    var text = Resources.Load<TextAsset>($"Tuning/{id}.tuning");
    if (text != null) JsonUtility.FromJsonOverwrite(text.text, file);
    else Debug.LogWarning($"No Tuning/{id}.tuning.json");
    files[id] = file;
    return file.values;
  }
  [Serializable] class File<T> where T : class, new() { public T values = new(); }
#if UNITY_EDITOR
  public static bool Apply(string id, string json) {
    if (!files.TryGetValue(id, out var file)) return false;
    JsonUtility.FromJsonOverwrite(json, file);
    return true;
  }
  [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
  static void Clear() => files.Clear();
#endif
}
// [Serializable] public class PlayerTuning { public float speed = 5; public Jump jump = new(); }
// transform.position += dir * Tuning.Get<PlayerTuning>("player").speed * Time.deltaTime;
```

- **Live:** `Link.cs` keeps each file as a Newtonsoft `JObject` (a dependency of the Pipeline package [doc]), applies the JSON Patch ops (`add`, `replace`, `remove`), and hands the whole text to `Tuning.Apply` through the glue
  file. One write per `sync` with the last value, however fast the drag. The first patch for a file reads it from disk. Then `applied {level:"now", files, count}`.
- **Drafts:** Daichi writes the file itself 150 ms after the last drag, drafts too (`apply_edit`, `handlers.rs`). So a fresh start has the draft's values. It also means Unity sees a changed asset; with Auto Refresh on and Unity in
  front it re-imports one small text file. T7 measures the hitch.
- **Reset and undo** arrive as `reload {files}` and `patch`. `null` = the file is gone: keep the last values.
- **Lists** are replaced whole by `FromJsonOverwrite`. Don't keep a list or an element; read it through `Tuning.Get` each time. Whether nested objects are kept in place isn't written anywhere (T7); reading through `Get` is right
  either way.
- **Copied at boot** (`Awake` puts speed in a field): the change doesn't show. A knob with `apply: "scene"` or `"restart"` says so; no part of the app sends `restart-scene` today, so Daichi shows "Restart to see it".
- **A knob whose name isn't in the class** changes nothing, silently: `JsonUtility` skips it. The inspector's `applied` note can't tell. Say so in the guide.
- `JsonUtility` has no dictionaries. Use lists of `[Serializable]` items.
- **An agent edits the file on disk:** web games hear it from Vite. Here nobody tells the game, so the daemon must send `reload` (section 13).
- **ScriptableObjects** are how Unity people keep numbers, and they stay. Daichi's Configs tab doesn't read them. The agent moves the numbers the user wants to tune into a tuning file; a ScriptableObject can read from it in
  `OnEnable`.

### Watches, Moments, console, errors, speed numbers
- **Watches:** `Kit.Watch("hp", () => player ? player.hp : null, "hp")` in the glue file. Read four times a second, sent when changed. Use Unity's own null test: a destroyed object isn't C# `null`.
- **Moments:** `[Moment("hit")] static void Hit(Vector2? at)` in the glue file plays the game's own effect. There is no Unity player for Daichi's moment files.
- **Console:** `Application.logMessageReceivedThreaded` [doc]. It can come from any thread: only put it in the queue. `Error`, `Exception`, `Assert` → `error` with stack; `Warning` → `warn`. Cap 200 a second, then one line "… N more". Messages starting `[daichi]` from us aren't sent back.
- **Compile errors** come before the game runs, from `console get --level error`; they go in the run's log.
- **Speed:** once a second, `fps` from `Time.frameCount`; `ms` and `draws` from `ProfilerRecorder` ("Main Thread", "Draw Calls Count" [think] T4). In the Editor these include the Editor's own work. Label them "in the Editor".

### Pictures, clips, frame by frame, side by side
- **Picture:** the bridge runs `capture game_view --output-path Temp/daichi/<name>.png --width W --height H`, reads the file, sends `capture-shot` as a data URL, deletes it. Always pass the game's own size (`sync` answers with it): the default is 1280×720, which stretches a phone game. Largest side 4096 [doc]. While paused it holds the last frame drawn [doc].
- **Clip:** not in the first version. Then Unity's Recorder package (`com.unity.recorder` 5.1.8 [doc]) if the user agrees to add it; the bridge sends the MP4 as `record-piece` messages with `ext: "mp4"`, which `capture_message` in `link.rs` already takes.
- **Frame by frame:** `daichi frames --count 8 --every 3`: pause, `Time.captureDeltaTime = 1f/30`, `Step()`, capture, repeat, put back. Game time is then exact; `unscaledTime` isn't [doc]. Today's `crates/engine/src/show` is headless Chrome and isn't used.
- **Play check** (`play_check`, `crates/engine/src/scenarios.rs`): Chrome only. For Unity a Scenario shows "not checked", never "broken".
- **Side by side:** no. Two Editors can't open one project [doc]. Hide it. Multiplayer Play Mode's clones could do it later (question 7).

### Reconnecting
| What restarts | What happens |
|---|---|
| Code reload while playing (user's setting "Recompile And Continue Playing", Unity's default [doc]) | Our statics are gone. Before it, waiting messages go to `SessionState` (`AssemblyReloadEvents.beforeAssemblyReload`); after it, `Link.cs` sees `isPlaying` and sends `hello`, `scenarios`, `status`. The Scenario that was running is over. The game itself often breaks here: its private fields are lost. The card says "Code changed: restart" |
| Daichi's daemon | Unity keeps playing. The UI comes back with Play off; pressing Play attaches. `Link.cs` keeps at most 500 messages |
| Unity | exit 12; Play turns off |
| The CLI process | the bridge starts it again; nothing is lost, the queue is in Unity |

`codeLoadCount` in `editor status` goes up by one per reload [doc]; the bridge uses it to know one happened.

### Several copies at once
One Editor per project [doc]. The **Devices** tab shows stills: for each device `screen`, one `Step()`, `capture`, then the old size back. The game must be paused for it, and is. Two Unity games open in Daichi: two Editors, two
bridges; three is the licence's limit. `popout` and "open in browser" are hidden.

### The agent itself
Agents use the same CLI in their terminal, with Unity's own skill (`unity pipeline install` adds it [doc]):

```sh
unity command script recompile --wait          # compile; exit 6 lists the errors
unity command editor.playmode stop             # if it was playing
unity command daichi prepare --scenario boss   # our command: what the next Play starts with
unity command editor.playmode start --wait
unity command daichi state                     # our command: is the Scenario on, done or failed, and why; the screen's size
unity command capture game_view --output-path Temp/shot.png --width 1080 --height 1920
unity command console get --level error
unity command editor.playmode stop
```

- It is the **same Editor the user has open**. An agent that starts Play mode takes it from the user, so `daichi state` also says `userPlaying: true` when Daichi's Play started this run. Information only; nothing is refused.
- An agent in its own git worktree needs its own Editor and its own full import, minutes and gigabytes, and counts toward three. One agent at a time drives Unity; others edit files.
- With no Editor open, `unity open <path> --batchmode --until-ready` starts one without a window [doc]; `capture game_view` still draws there when the PC has a graphics card [doc].

## 5. The add-on

One folder, `Assets/Daichi/`, all of it Editor-only. Deleting it leaves the game whole.

```
Assets/Daichi/Editor/
  Kit/Daichi.Kit.asmdef          attributes, Kit, Inputs, Runner        always compiles
  Input/Daichi.Input.asmdef      tap and press                          only with the Input System
  Link/Daichi.Link.asmdef        the commands and message handlers      only with com.unity.pipeline
  DaichiGame.cs                  this game's glue; the agent edits it
  Scenarios/*.cs  Actions/*.cs   the agent writes them
Assets/Scripts/Tuning/Tuning.cs  ships with the game; only when it uses tuning files
```

**Why not a package.** Scenarios must call the game's code. Most games keep it in `Assembly-CSharp`, which an asmdef can't reference [doc], and a package needs asmdefs. Loose files in an `Editor` folder land in
`Assembly-CSharp-Editor`, which sees both the game and our asmdefs. It also changes no manifest.

**The exception.** If an `.asmdef` sits in `Assets/` itself, loose files would join that assembly and could **ship** [think] T9. Then `daichi content add` also writes `Assets/Daichi/Editor/Daichi.Game.asmdef`: `includePlatforms:
["Editor"]`, references `Daichi.Kit` and every asmdef of the game that isn't Editor-only.

All three asmdefs are Editor-only. `Daichi.Link.asmdef` follows Unity's page "Ship commands in your own package":

```json
{ "name": "Daichi.Link", "includePlatforms": ["Editor"],
  "references": ["Daichi.Kit", "Unity.Pipeline.Attributes", "Unity.Pipeline"],
  "defineConstraints": ["DAICHI_HAS_PIPELINE"],
  "versionDefines": [{ "name": "com.unity.pipeline", "expression": "1.0.0", "define": "DAICHI_HAS_PIPELINE" }] }
```

`Daichi.Input.asmdef` is the same with `com.unity.inputsystem`, `Unity.InputSystem` and `DAICHI_HAS_INPUT`. References are by name, so our files need no GUIDs and Unity writes the `.meta` files.

**The heart of `Link.cs`** (not compiled: no C# compiler or Unity here; T1 is its first test):

```csharp
using System; using System.Collections.Concurrent; using System.Threading;
using Newtonsoft.Json.Linq; using Unity.Pipeline.Commands;
using UnityEditor; using UnityEditor.SceneManagement; using UnityEngine;

namespace Daichi {
  [InitializeOnLoad]
  static class Link {
    static readonly ConcurrentQueue<JObject> inbox = new(), outbox = new();
    static long lastTick = DateTime.UtcNow.Ticks;
    static volatile bool playing, paused;
    static volatile int frame;
    static uint width, height;
    static bool greeted;                               // one hello per Play, also when Play itself reloads the code

    static Link() {
      EditorApplication.update += Tick;
      EditorApplication.playModeStateChanged += OnState;
      Application.logMessageReceivedThreaded += (text, stack, type) => Out(Messages.Log(text, stack, type));
      AssemblyReloadEvents.beforeAssemblyReload += () =>
        SessionState.SetString("daichi.out", new JArray(outbox.ToArray()).ToString());
      EditorApplication.delayCall += () => {           // code reloaded
        foreach (var m in JArray.Parse(SessionState.GetString("daichi.out", "[]"))) Out((JObject)m);
        SessionState.EraseString("daichi.out");
        if (EditorApplication.isPlaying && !greeted) Hello();
      };
    }

    // Answers even when the game hangs: it touches no Unity object.
    [CliGroupCommand("daichi", "Swap messages with Daichi's Play tab.", MainThreadRequired = false)]
    internal static ExitCode Sync(CommandContext cmd,
        [CliArg("messages", "JSON array of link messages")] string messages = "[]") {
      foreach (var m in JArray.Parse(messages)) inbox.Enqueue((JObject)m);
      var list = new JArray();
      while (list.Count < 200 && outbox.TryDequeue(out var o)) list.Add(o);
      cmd.Result.Write(new { playing, paused, frame, width, height, messages = list,
        idleMs = (DateTime.UtcNow.Ticks - Interlocked.Read(ref lastTick)) / TimeSpan.TicksPerMillisecond });
      return ExitCode.Success;
    }

    [CliGroupCommand("daichi", "What the next Play starts with.")]
    internal static ExitCode Prepare(CommandContext cmd,
        [CliArg("scenario", "Scenario id")] string scenario = "",
        [CliArg("inputs", "JSON object")] string inputs = "{}") {
      SessionState.SetString("daichi.scenario", scenario);
      SessionState.SetString("daichi.inputs", inputs);
      var first = Array.Find(EditorBuildSettings.scenes, s => s.enabled);
      if (first != null) {
        if (!SessionState.GetBool("daichi.sceneSet", false)) {     // keep the user's own setting once
          var old = EditorSceneManager.playModeStartScene;
          SessionState.SetString("daichi.oldScene", old ? AssetDatabase.GetAssetPath(old) : "");
          SessionState.SetBool("daichi.sceneSet", true);
        }
        EditorSceneManager.playModeStartScene = AssetDatabase.LoadAssetAtPath<SceneAsset>(first.path);
      }
      return ExitCode.Success;
    }

    static void Tick() {
      Interlocked.Exchange(ref lastTick, DateTime.UtcNow.Ticks);
      playing = EditorApplication.isPlaying; paused = EditorApplication.isPaused;
      if (playing) { frame = Time.frameCount; Speed.Tick(); }
      PlayModeWindow.GetRenderingResolution(out width, out height);  // not Screen.width: outside the game loop it may mean another window
      while (inbox.TryDequeue(out var m)) Messages.Handle(m);   // main thread; each in its own try/catch
      Messages.Report();                                        // status, perf, watches when changed
    }

    static void OnState(PlayModeStateChange s) {
      if (s == PlayModeStateChange.EnteredPlayMode) {
        if (SessionState.GetBool("daichi.sceneSet", false)) {
          var path = SessionState.GetString("daichi.oldScene", "");
          EditorSceneManager.playModeStartScene = path == "" ? null : AssetDatabase.LoadAssetAtPath<SceneAsset>(path);
          SessionState.EraseBool("daichi.sceneSet");
        }
        if (!greeted) Hello();
        var id = SessionState.GetString("daichi.scenario", "");
        SessionState.EraseString("daichi.scenario");
        if (id != "") Runner.Start(id, Messages.Inputs(SessionState.GetString("daichi.inputs", "{}")), afterFrames: 1);
      }
      if (s == PlayModeStateChange.ExitingPlayMode) { Runner.Cancel(); Speed.Leave(); greeted = false; }
    }

    internal static void Out(JObject m) { if (outbox.Count < 500) outbox.Enqueue(m); }
    static void Hello() { greeted = true; Out(Messages.Hello()); Out(Messages.Scenarios()); Out(Messages.Status()); }
  }
}
```

`Messages` (one `switch` on `type`, following the table in section 4) turns inputs into a plain dictionary for `Kit`, because `Kit` must compile without Newtonsoft. `Daichi.Input` sets `Kit.Tapper` and `Kit.Presser` in an `[InitializeOnLoadMethod]`; unset, `Tap` and `Press` throw their "old input" message. If Play never starts, the user's own start scene comes back at the next Play.

**The runner:**

```csharp
public static async void Start(string id, Inputs inputs, int afterFrames = 0) {
  Cancel();
  var mine = cts = CancellationTokenSource.CreateLinkedTokenSource(Application.exitCancellationToken);
  try {
    for (var i = 0; i < afterFrames; i++) await Awaitable.NextFrameAsync(mine.Token);
    if (!Scenarios.TryGetValue(id, out var method)) throw new Exception($"[daichi] no [Scenario(\"{id}\")] method");
    var result = method.Invoke(null, Args(method, new Kit(mine.Token), inputs));
    if (result is Awaitable a) await a; else if (result is Task t) await t;
    Done?.Invoke(id, true, null);
  }
  catch (OperationCanceledException) when (mine.IsCancellationRequested) { }   // a newer pick, or Play ended
  catch (Exception e) { Done?.Invoke(id, false, e is TargetInvocationException { InnerException: { } inner } ? inner : e); }
}
```

**The glue**, so our code never guesses the game's names:

```csharp
// Assets/Daichi/Editor/DaichiGame.cs
static class DaichiGame {
  [InitializeOnLoadMethod] static void Wire() {
    Kit.ApplyConfig = Tuning.Apply;
    Kit.Busy = () => false;                       // DOTween: any PlayingTweens() with Loops() != -1
    // Kit.Watch("coins", () => Wallet.Coins);
  }
}
```

**Release builds.** Everything but `Tuning.cs` is in Editor-only assemblies, which Unity leaves out of players [doc]. Proof, one command after a build: no `Daichi.*.dll` in the Mono build's `*_Data/Managed`, and for IL2CPP no
`Daichi.Kit` in `global-metadata.dat`. In `Tuning.cs` only the `#if UNITY_EDITOR` part is ours. The Pipeline package's runtime server is off by default and Unity says never to turn it on in production [doc]; Daichi never turns it
on.

**Updates:** `daichi content update` replaces `Kit/`, `Input/`, `Link/`. `DaichiGame.cs`, `Scenarios/`, `Actions/` and `Tuning.cs` are the game's.

## 6. Scene view

The scene file is Unity's YAML (`.unity`, `.prefab`). **Unity writes it, always**: Daichi and agents never edit it as text while the Editor is open, because the Editor holds its own copy and one of the two is lost. All calls below
are the Pipeline package's own commands [doc].

| Level | Calls | Notes |
|---|---|---|
| 1 look and list | `scene list_open`, `scene get_hierarchy --depth 2`, `capture scene_view` or `capture game_view` | Nodes have `instanceId`, `hierarchyPath`, `components`. Load children when opened: big scenes have thousands |
| 2 click and read | own command `daichi rects`: `RectTransform.GetWorldCorners` or `Renderer.bounds` through the camera; `component get_properties` | `HandleUtility.PickGameObject` is for mouse events in the Scene window [doc], so picking uses our rectangles |
| 3 change and save | `component set_properties`, `gameobject set_active`, `rename`; `scene save` | Goes through Unity's Undo. Ctrl+Z in Daichi: own command `daichi undo` → `Undo.PerformUndo()`. It undoes the last thing in Unity, the user's too: show its name first (`Undo.GetCurrentGroupName()`) |
| 4 drag | `gameobject set_transform`, on drop only | The outline moves in Daichi; Unity draws the true picture after |
| 5 open one scene | `scene open --path` | It refuses to drop unsaved work and lists it [doc]. Never pass `--discard` for the user; ask |

- **Only when stopped.** Scene commands fail in Play mode, and changes to a playing scene vanish on Stop [doc]. While playing, levels 1 and 2 work, 3 to 5 say "Stop to edit".
- **Additive scenes:** one root per open scene in the list. **Prefab Mode:** when open, `gameobject find` includes it; show it as its own root.
- **A prefab in a scene:** a change is an override on that copy. "Change them all" is `prefab apply_overrides`. The inspector must say which.
- **Ids:** use `globalId` between sessions; it needs a saved scene and isn't for Play mode [doc]. `instanceId` only until the next reload.
- **Fields:** map serialized property types to the shared `fields`: Float, Integer, Boolean, String, Color, Vector2/3/4, Enum → `choice`, ObjectReference → `asset`. Anything else read-only as text.

Worth doing first: level 1, and a **Show in Unity** button. The user has Unity's own scene view open; levels 3 to 5 copy it for little gain. Do them last, if asked for.

## 7. Everything an agent and a user can do

1. **New game.** The agent runs `unity projects create "<Name>" --output-dir <dir> --template 2d|3d` (URP), then "Connect" adds the Pipeline package and our folder. The user signs in, picks the licence and accepts Unity's terms themselves.
2. **Existing game opened first time.** `project.json` says `unity`. Nothing is added until the user presses Connect.
3. **Set-ups agents pick.** All C#. 2D or 3D URP; old or new input; asmdefs or not; DOTween, Cinemachine, Addressables. Handled in sections 3 and 5.
4. **The user has Unity open too.** Normal: it is the only way. One Editor, shared. Unsaved work is never dropped.
5. **Unity missing or wrong version.** Say which version `ProjectVersion.txt` asks for. `unity open` picks it; if it isn't installed the CLI says so. Never upgrade a project.
6. **First open.** Minutes to much longer. "Unity is importing", no time-out. `Library/` must not be watched or indexed (section 10).
7. **Code edited while playing.** Unfocused, Unity doesn't import until asked [doc]. The guide says: stop, recompile, play. `[MethodReload]` can swap one method live [doc]; the agent may use it.
8. **Doesn't compile:** Play fails with the errors listed. **Crash at boot:** exceptions in the console; the game stays up. **Hang:** see Scenarios.
9. **Agent changes a scene the user is looking at.** Through commands: it shows at once and can be undone. As text on disk: Unity asks to reload, and unsaved work can be lost. The guide forbids it.
10. **Several agents:** commands wait in one line. A second Play from an agent takes the game from the first. One drives Unity. **Several games:** up to three Editors.
11. **Agent looks itself:** section 4, last part.
12. **Renames or deletes a Scenario, config, scene.** The JSON goes: it leaves the list. The method goes: "no `[Scenario("x")]` method". A config goes: last values stay until restart. A scene outside the build list: `LoadScene` fails with Unity's own message.
13. **Slow load, Scenario picked early.** The pick is in `SessionState`; it runs when Play starts. `Until` waits 30 s of game time.
14. **"The engine object made late or twice."** Doesn't apply: Unity owns the loop.
15. **Pick, pick another, pick the same again.** Before Play has started: the last pick wins. After: each is a new Play, or a quick jump that cancels the older run.
16. **Throws, hangs, unknown id:** section 4, Scenarios.
17. **Needs a save, a server, luck.** The Scenario sets the state by calling the game. `UnityEngine.Random.InitState(seed)` fixes Unity's own random only.
18. **Pause in every state:** table in section 4. During a scene load, `LoadSceneAsync` may finish loading but doesn't switch until resumed [think] T5.
19. **Own pause, time scale, fixed step:** Speed keeps the game's value apart. A game that calls `Physics.Simulate` itself does it in `Update`, so it stops too.
20. **Config every frame:** live. **At boot:** restart. **In a list:** live if read through `Get`. **60 drags a second:** the last value per `sync`.
21. **User drags while the agent edits the same file.** The daemon owns this today and it is the same: Reset leaves a file someone else changed (`ResetResult.skipped`).
22. **Slow, failing, scene-loading actions:** section 4, Actions.
23. **Several screens:** stills in turn. Turned: yes. Notches: Unity's Simulator, by hand. Density: real pixels are sent.
24. **Touch, keys, gamepad, pointer lock, text, sound:** Unity's own window, all native. Sound needs no click first. The mouse is touch in the Simulator view only.
25. **Daichi's Play tab hidden.** The game must **not** pause: the user may be playing in Unity right now. `SharedGame.tsx` needs the exception (section 10).
26. **Daichi restarts, the game restarts:** section 4, Reconnecting.
27. **Picture:** yes. **Clip:** later. **Strip:** `daichi frames`.
28. **Old and new side by side:** no; hidden.
29. **Multiplayer:** Unity's Multiplayer Play Mode, up to four players, needs its package and 6000.3+ [doc]. While one of its scenarios is active, `editor.playmode start` refuses on 6000.5+ [doc]; show that message. **Local server:** a second `run` entry, as today. **Login:** Scenarios call the game's test login.
30. **Release builds:** section 5, proof.
31. **Uninstalled:** the game builds and runs. `Assets/Daichi/` is Editor-only; delete it when you like. The Pipeline package is Unity's; it stays or goes by choice.

Only in Unity:

32. **Unity asks something** (save, upgrade, terms, Safe Mode): Daichi shows the words and brings Unity forward.
33. **Unity's focus.** Clicking in Daichi takes focus from the game. Run In Background keeps it playing.
34. **Licence or sign-in ran out:** the CLI's own message is shown as it is.
35. **The user changes the scene during Play and presses Stop.** Unity throws the changes away, as always. Nothing Daichi can save.
36. **Asset Store or Git packages that don't compile** put the project in Safe Mode: see 8.
37. **Git conflicts in `.unity` files.** Unity's own merge tool, `UnityYAMLMerge`, comes with the Editor [doc].

## 8. The other tabs

| Tab | What differs |
|---|---|
| Animation and characters | Characters rigged in Daichi don't play in Unity: no player. Sprite sheets work (`Sprite` import with slicing by Unity's importer). Agents use Animator, Timeline, 2D Animation |
| Feel | Daichi's moment files have no Unity player. `[Moment]` methods play the game's own effects |
| UI | Screens are uGUI or UI Toolkit, made by the agent. Mockups in Design are still the picture to follow |
| Sound | Files go in `Assets/Audio/`; Unity imports them. Play them with the game's own code |
| Assets | Daichi writes files under `Assets/`; Unity makes `.meta` on the next refresh. Moving or deleting an asset outside Unity breaks references unless its `.meta` goes along [doc]: moves must take both |
| Code | Reads C# as text. No C# parsing (`Lang::from_path` knows TypeScript and JavaScript), so "where is it used" lists are empty |
| Build and release | New builder: `unity build` for desktop, Android, iOS, web. A build machine needs its own licence: a serial or floating licence; **Personal isn't allowed on build servers** [doc]. Builds take minutes; the Editor must be closed for the same project, or use `build run` in the open one |
| Studio | Pictures work; clips later |
| Testing | `unity command test run --mode editor`, or `playmode` with `--async-tests true --wait`. Exit 8 = tests failed. The headless Chrome play check doesn't work |
| Retention | No bots and no funnel until the game sends events; later |
| Releases | The gate: `unity command script recompile --wait` and the tests |
| Study | Already reads other people's Unity games (`crates/intake/src/app/unity.rs`). Nothing changes, and none of its output goes into a user's game |

## 9. What the agent is told

Draft of `sections/engines/unity-skill.md`, given as the `daichi-engine` skill:

```md
---
name: daichi-engine
description: How this Unity 6 game is built, run and looked at with Daichi. Read before touching code, scenes, numbers or Scenarios.
---
# This game is made with Unity 6

Unity's own skill (`unity-pipeline`) covers the commands in full; read it for anything about `unity command`.
If it is missing: `unity skill install <your client> --skill unity-pipeline`.

## The Editor is shared
- The user has this project open in Unity. A project has one Editor, so you use theirs.
- Pass `--project-path <this folder>` on every `unity command`, or set `UNITY_PROJECT_PATH`.
- Never use `--discard`, never quit Unity, never close or replace a scene with unsaved changes. Ask.
- Reach Unity only through the `unity` command line. Don't add other bridges or MCP servers.
- Unity asks something in a dialog: tell the user what it says. Don't accept terms for them.

## Look at your work
    unity command script recompile --wait      # after any C# change; exit 6 lists the errors
    unity command daichi prepare --scenario boss   # leave it out to start normally
    unity command editor.playmode start --wait
    unity command daichi state                 # is the Scenario on, done or failed; the screen's size
    unity command capture game_view --output-path Temp/shot.png --width <w> --height <h>
    unity command console get --level error
    unity command editor.playmode stop
Look at the picture and read the console, then stop. `daichi state` also says when the user is the one playing. `Temp/` isn't in git.
Changing code during Play loses the game's state: stop first.

## Where things are
- `Assets/Scenes/` scenes · `Assets/Prefabs/` · `Assets/Scripts/` · `Assets/Audio/` · `Assets/Art/`
- `Assets/Resources/Tuning/<id>.tuning.json` numbers the user tunes in Daichi
- `Assets/Daichi/Editor/` Scenarios, Actions and the glue; Editor-only, never in a build
- `.daichi/` Daichi's own files; Unity doesn't see them
- Don't read or search `Library/`, `Temp/`, `Logs/`, `obj/`, `UserSettings/`.

## Scenes and prefabs
- Never write `.unity`, `.prefab`, `.asset` or `.meta` files as text. Use `unity command scene|gameobject|component|prefab …`,
  or an Editor script run with `unity command script run --file AgentScripts/Build.cs --entry Build.All` (outside `Assets/`).
- Stop Play before changing a scene: changes made while playing are thrown away.
- Save after: `unity command scene save`.
- Add new scenes to the build list: `unity command scene add_to_build --path …`. Play starts from the first one.
- Move or delete an asset together with its `.meta`, or do it in Unity.

## Numbers
- Numbers the user may tune go in a tuning file, read through `Tuning.Get<PlayerTuning>("player").speed` where they are used.
  Don't copy them into a field in `Awake`: the user's slider would do nothing.
- The class is `[Serializable]` with public fields named as in the file. No dictionaries, no properties.
- Other data can stay in ScriptableObjects. In the Editor a changed ScriptableObject stays changed after Play: `Instantiate` it first.

## Scenarios
A Scenario is the real game started at one moment, for the user to look at. Two files with the same id:
`.daichi/scenarios/<group>/<id>.scenario.json` (name, inputs, chapters, events) and a method:
    [Scenario("boss")]
    static async Awaitable Run(Kit daichi, Inputs inputs) { … }
in `Assets/Daichi/Editor/Scenarios/`. Chapters are `[Scenario("boss.final-slam")]`, events `[Event("boss:loot-drop")]`.
- Call the game's own methods to get there. Wait with `await daichi.Until(() => …, "the arena")`, `Frames`, `Settled`; not with seconds.
- `Tap` and `Press` need the Input System package and Unity's window in front. With the old input, call the game's method.
- Don't use `Task.Run` or `ConfigureAwait(false)`.
- Buttons for the user ("Give coins"): `.daichi/actions/<group>/<id>.action.json` and `[GameAction("give-coins")]`.

## Starting clean
- Pressing Play doesn't reset static variables (Unity 6000.7's default). Mark them `[AutoStaticsCleanup]` on a `partial` class, or
  reset them in a `[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]` method. If something is
  different the second time you play, look here first.
- Unsubscribe from static events. `PlayerPrefs` stays between Plays.

## Time
- Move with `Time.deltaTime`. Daichi's speed menu multiplies `Time.timeScale`: don't compare it with 1.
- Things on unscaled time don't slow down.

## Sounds, effects, screens
- Use what the project uses already: uGUI or UI Toolkit, Input System or the old input. Don't mix in a second one.
- To let Scenarios wait for a sound or show a live number, add it to `Assets/Daichi/Editor/DaichiGame.cs`
  (`Kit.Note("sound:coin")`, `Kit.Watch("coins", () => …)`).
```

## 10. Changes in Daichi, file by file

| File | Change | Why Phaser is safe |
|---|---|---|
| `crates/project/src/config.rs` | `Engine::Unity`, label "Unity"; `RunCommand.view` (shared part) | new value; missing `view` = `page` |
| `crates/project/src/init.rs` | `detect_engine`: Unity first, by `ProjectSettings/ProjectVersion.txt` | a web game has no such file |
| `crates/index/src/scan.rs` | `SKIP_DIRS`: only for a project with that file, also skip `Library`, `Temp`, `Logs`, `obj`, `UserSettings`. `.gitignore` usually hides them, but not every game has one | tied to the Unity file; a web game may own a `Library` folder |
| `crates/core/src/daemon/project.rs` | same names for `UNWATCHED`, same condition. The watcher ignores `.gitignore`, so today it would watch all of `Library/`: hundreds of thousands of files | same |
| `crates/index/src/code.rs` | `scenario_id`, `action_id`, metadata: accept `.scenario.json`, `.action.json` (shared part) | adds an extension |
| `crates/engine/src/configs.rs` | `file_of`: a new config goes to the engine pack's folder, here `Assets/Resources/Tuning/` | others keep `src/tuning` |
| `crates/engine/src/actions.rs` | list `.action.json` | adds |
| `crates/core/src/daemon/unity.rs` | **new**: the bridge: CLI process, open/prepare/start/stop, `sync` loop, captures, `/link` client | only starts for `view: window` and `engine: unity` |
| `crates/core/Cargo.toml` | `tokio-tungstenite` moves from dev-dependencies to dependencies | no code uses it elsewhere |
| `crates/core/src/daemon/procs.rs` | `start_proc` and `proc_stop`: hand `view: window` + Unity to the bridge before anything is spawned | the branch isn't taken for `page` |
| `crates/engine/src/engines/unity.rs` | **new**: the engine pack: detect, defaults, files to copy, guide | one line in `engines::all()` |
| `crates/build/src/builder/unity.rs` | **new**: `Builder`; one line in `all()` in `crates/build/src/builder.rs` | `detect` is false for others |
| `runtime/unity/**` | **new**: the C# files, embedded like the loader's | not in any web bundle |
| `crates/engine/src/skills.rs` | give the engine pack's guide as `daichi-engine` (shared part) | others get none |
| `sections/engines/unity-skill.md` | **new**: section 9 | |
| `sections/daichi-skill.md` | one line: where a Unity game plays | |
| `crates/cli/src/main.rs` | the `init` engine names: `unity` | adds |
| `apps/web/src/areas/play/link.ts`, `RunState.tsx`, `GameView.tsx` | `view: window`: Play isn't greyed without a port; Restart and Scenarios call the daemon instead of reloading an iframe; hide what isn't in `can` | `page` keeps today's path |
| `apps/web/src/areas/play/SharedGame.tsx` | don't send `pause` when hidden for `view: window`; show the card instead of `GameFrame` | condition on `view` |
| `apps/web/src/areas/play/WindowGame.tsx` | **new**: the card: state, last picture, Show Unity, Unity's questions | not mounted for `page` |

`link.rs`, `runtime/src/phaser`, `runtime/src/link` and `runtime/src/three` aren't touched.

## 11. Steps

Before step 2: send the questions. Before any of it: the owner changes the "Never build with Unity" line in `CLAUDE.md` and `CONTRIBUTING.md`, and a person with a Unity account sets up one Windows, one macOS and one Linux PC with
a small 2D and a small 3D game.

0. **Try it by hand, no Daichi code.** Do T1 to T6 with a scratch game. *Seen:* the numbers written into section 2. If `sync` takes over 100 ms, or eats the agent's commands, stop and wait for question 4 or 5.
1. **Daichi knows a Unity game and doesn't choke on it.** `Engine::Unity`, detection, skipped folders, guide. *Seen:* open a big Unity project; CPU stays quiet; agents get the guide; Code and Assets list `Assets/`.
2. **A real Unity game plays from Daichi.** Connect button, bridge with open, start, stop, `hello`, `status`, console; the card. *Seen:* press Play in Daichi: Unity comes forward, the game runs, its logs show in Daichi; Stop ends Play and Unity stays open. Kill the daemon: Unity stays open.
3. **Pause, step, speed, restart, mute, picture.** *Seen:* each button; the game's own pause still works at 0.25×.
4. **Scenarios, quick jump, chapters, Events, Actions.** *Seen:* a boss fight from the list, twice, the same both times; one that throws; one that hangs; two picked fast.
5. **Configs and watches.** *Seen:* drag jump height while running; Reset; an agent edits the file and the game follows.
6. **Agent's commands:** `daichi state`, `daichi frames`. *Seen:* an agent makes a change and shows a picture of it, with nobody touching Unity.
7. **Sizes, Devices stills, Scene view level 1.**
8. **Builder; clips with Recorder; Scene view 2 to 5** if wanted. Each on its own.

## 12. Risks and open questions

1. **The terms.** Unity can say no, set a rate, or take permission back at any time. Everything here depends on it. Nothing in this plan should ship before the answers.
2. **Poll and queue.** Every message goes through a line shared with the agent. Panels lag while an agent runs tests.
3. **Unity's reload.** Seconds per code change, more in big games. The user will feel it. It isn't Daichi's to fix.
4. **Version drift.** The CLI is six weeks past 1.0 and changes weekly; Unity says the command API "can still change". Pin nothing; read `unity --version` into bug reports.
5. **Unity 7000** drops today's code reload for a new runtime. `AssemblyReloadEvents` and `[InitializeOnLoad]` need a new look then.
6. **Statics.** Old games ported to 6000.7 will play differently the second time. Users may blame Daichi.

Nothing was run in Unity. The tests, for a person or agent on a PC with a licence:

| | Test | Decides |
|---|---|---|
| T1 | `Daichi.Link` alone in an empty project. Run `unity --non-interactive --no-banner shell --protocol ndjson`, send `{"id":"1","argv":["command","daichi","sync"]}` 200 times; note the answer's exact shape, median and worst time, CPU of CLI and Editor. Then the same with `unity command … --format json`; again during `test run`; again while a `while(true){}` runs in `Update`; and send `editor status` while a `sync` waits | the transport, the rate, and that our command shows up |
| T2 | Time from `editor.playmode start` to `hello`: no change; one script changed; on 6000.0, 6000.3, 6000.7; small and big project | what Play feels like, the card's words |
| T3 | `unity open` from a shell in its own process group; end the group. On all three systems | that Stop and a daemon restart can't close Unity |
| T4 | While paused: `capture game_view`; `SetCustomRenderingResolution`, `Step()`, capture. List `ProfilerRecorderHandle.GetAvailable` | pictures, Devices stills, perf names |
| T5 | A scene with one of each: `Update` counter, `FixedUpdate`, coroutine with both waits, `Awaitable`, `Task.Delay`, Animator, particles, DOTween, looping sound, VideoPlayer, `LoadSceneAsync`. Pause 20 s, resume; log each before and after. Then `Step()` 10 times and log `deltaTime` | the pause table |
| T6 | `QueueStateEvent` with Unity behind another window. Then the same after setting, in memory, `InputSystem.settings.editorInputBehaviorInPlayMode = AllDeviceInputAlwaysGoesToGameView` and `backgroundBehavior = IgnoreFocus`; check that the settings file on disk doesn't change | whether `Tap` needs `editor focus` |
| T7 | `Tuning.Get`, keep the nested object, `Apply`, compare references; a list; a private generic wrapper with `JsonUtility`; `Resources.Load("Tuning/player.tuning")`. Then drag for 10 s with Auto Refresh on and watch frame times. Then an IL2CPP build with stripping on High | the reader |
| T8 | Play, set `Time.timeScale` with `Speed`, press the game's pause, resume, Stop; read the project's Time settings after | that speed leaves nothing behind |
| T9 | Release builds, Mono and IL2CPP, with and without an `.asmdef` in `Assets/`: search the output for `Daichi` | the "nothing of ours" proof |
| T10 | Remove `com.unity.pipeline`: the project must compile. Remove `Assets/Daichi/`: same | uninstalling |

## 13. What I need from the shared part

**Additions**

1. New messages: `mute {on}` and `screen {width, height}`. Mute and size live in the web frame today, so nothing carries them to a native game. The README lists `mute` in `can` but has no message.
2. **Start and restart through the daemon.** For `view: window` or `frames`, `proc.start` and `proc.restart` (`crates/core/src/rpc.rs`) take optional `scenario` and `inputs`. `link.send` can't start a game that isn't connected.
3. **A run Daichi doesn't own.** "Stop ends the process" (README, 2) must have an exception: when the program is the user's own editor, Stop ends Play only, and Daichi never kills it.
4. **A route that isn't `DAICHI_LINK`.** Unity's terms may allow only its CLI. The daemon must accept a bridge that joins `/link` for the game. The device token and a loopback client already work.
5. **Files changed on disk → `reload {files}`** for sessions that aren't pages. `apply_to_games` (`crates/core/src/daemon/project.rs`) relies on Vite for content.
6. **A third `source` for tree nodes**: `{ engine: "<id>" }`, neither a Daichi file nor a line of code. `NodeSource` in `runtime/src/core/link.ts` has only those two.
7. The engine pack says which folders to skip and where new tuning files go; `SKIP_DIRS`, `UNWATCHED` and `file_of` ask it.
8. `SharedGame.tsx` pauses a hidden game. Not for `window`.
9. The play check reports "not checked" for engines it can't play.

**Mistakes in the README**

- "An unsaved change (a draft) reaches the running game but **not the file until Save**" is wrong. The file is written 150 ms after the last edit, drafts included (`apply_edit`, `crates/core/src/daemon/handlers.rs`; the top of `drafts.rs` says the same). Save forgets the old state; Reset writes it back.
- The session list has `scenario`; the app's shared game only has `game` (`GameSession`, `apps/web/src/stores/game.ts`). It misses `scene` (`SharedScene.tsx`) and `popout` (`GameView.tsx`).
- "`hello` clears everything known about that session": logs, perf, tool, space and the last capture stay (`apply`, `crates/core/src/daemon/link.rs`).
