# Building with Unity

**Daichi can't run a Unity game yet.** The user plays it in Unity. You work on its files, and on everything around it here. The one thing that does play here is a finished web
build (below).

What this guide says about Unity is from Unity's own documentation (6000.3, December 2026) and was **not tried** in Unity.
Where the project, or Unity itself, says something else, that is right.

## What there is in Daichi for this game

| Works as in any game | |
|---|---|
| This chat, Code, Design, Directions, Releases, Study | nothing differs |
| Assets | every picture, sound and model under `Assets/`. Unity's own `Library/`, `Temp/`, `Logs/` and `UserSettings/` are left out |
| Animation | a character made here goes into the game as pictures (the `daichi-animation` skill) |

| Not here | Instead |
|---|---|
| Play, with Scenarios, Actions, Configs, Moments, Scenes; `daichi link`, `daichi show scene:…` | the user presses Play in Unity, or a web build |
| Testing, Retention | Unity's own tests (the `daichi-test` skill) |
| Build | Unity makes the builds (the `daichi-build` skill) |

So **don't write** `.daichi/scenarios/`, `.daichi/actions/`, `*.tuning.json` or `*.scene.json`: nothing would ever read them. Other skills
talk about them; that is for games Daichi runs. In your last message leave out Configs and Scenarios, and let **Try it** say which
scene to open in Unity, what to press, and what to look at.

## Daichi's words here

| Daichi | In Unity |
|---|---|
| Scene | a `.unity` file in `Assets/Scenes/` |
| Actor | a prefab, with its script beside it or in `Assets/Scripts/` |
| Screen | a prefab with a `Canvas`, or a `.uxml` with its `.uss` |
| Config | a field shown in Unity's Inspector, or a ScriptableObject (the `daichi-config` skill) |
| Moment | a method that plays it: particles, a shake, a sound |

## The project

- The folder Unity opens is the one with `Assets/`, `Packages/` and `ProjectSettings/`. It can be one or two folders below the game's top.
  The version is in `ProjectSettings/ProjectVersion.txt`; `daichi engine` says it too. Only a person moves a project to another version.
- `Packages/manifest.json` says what it uses. Read it first, and stay with that: `com.unity.inputsystem` (or the old `Input`),
  `com.unity.render-pipelines.universal` (or another), uGUI or UI Toolkit.
- Folders in `Assets/` with a meaning: `Editor/` never gets into the game; what is in `Resources/` always does; `StreamingAssets/` is copied as it
  is. Names that begin with `.` or end with `~` Unity doesn't see: a good place for notes and sources.
- Code with an `.asmdef` in its folder can't use code without one.
- Don't read, search or change `Library/`, `Temp/`, `Logs/`, `UserSettings/`.

## A web build plays in Daichi

When Unity has built the game for the web (File › Build Profiles › Web, into `Builds/Web` for example), Daichi's Play shows that build at every device's size. Say where it is in
`.daichi/project.json`, from the game's top folder, and the user presses Play:

```json
"run": { "client": { "cmd": "node .daichi/local/kit/serve-folder.js Builds/Web $PORT", "port": 5190 } }
```

It is the game as it was when it was built: after a change somebody builds again, which takes minutes, and presses Restart. Scenarios, Actions and Configs stay out of reach. Keep the
build outside `Assets/`. This was tried with a real web build (Unity 2020.3), plain and packed with gzip and Brotli; not with one of Unity 6.

## What you write, and what Unity writes

- **You:** `.cs`, `.shader`, `.hlsl`, `.uxml`, `.uss`, `.asmdef`, `.json`, pictures, sounds.
- **Unity:** `.unity`, `.prefab`, `.asset`, `.mat`, `.controller`, `.anim`. They look like text, but every line hangs on numbers in other files, and
  the user may have the same file open with changes that aren't saved. Never edit them by hand. Have Unity change them (below), or tell the
  user what to do in Unity, click by click.
- **`.meta`:** each file in `Assets/` has one with its number, which is how scenes find it. Move, rename or delete a file together with its `.meta`,
  or everything that used it loses it. Never write one: Unity makes it when it first sees a new file.

## Reaching Unity

Unity's terms let an agent use Unity only through a door Unity names for that, its own command line tool `unity` (Terms of Service, 17.2(ff) and 26,
November 2026). So don't start or click the Unity editor in another way, and don't add another bridge or MCP server.

It needs three things: `unity` on this PC, the package `com.unity.pipeline` in `Packages/manifest.json` (Unity 6.0 or newer), and the project open in
Unity. **Is one missing, say so and go on without it.** Installing, signing in and accepting terms are the user's.

```sh
unity command editor status --project-path .              # the folder with Assets/; does it answer
unity command script recompile --wait                     # after a change to code; ends with 6 when it doesn't compile
unity command console get                                 # what Unity says
unity command editor.playmode start                       # starts nothing when the code doesn't compile
unity command capture game_view --output-path Temp/shot.png --width 1080 --height 1920
unity command editor.playmode stop
unity command prefab                                      # what a group can do: also scene, gameobject, component, asset
```

- It is the editor the user has open: one project, one editor. Ask before you press Play in it, stop it when you have looked, and never close or
  replace a scene that has unsaved changes.
- What is changed while the game plays is gone when it stops. Stop first, change, then `unity command scene save`.
- `--wait` needs version 1.2 of the package. Without it, ask `unity command script recompile_status`.

**Without `unity`** nothing here compiles your code. Keep each change small, read what you call instead of guessing its name, and say plainly in your last
message that it wasn't compiled or played. The user clicks into Unity's window, it compiles, and red lines in its Console are what to send you.

## What goes wrong

- A field that gets another name loses its value in every scene: `[FormerlySerializedAs("oldName")]` above it keeps it.
- `?.` and `??` don't notice a Unity object that was destroyed. Compare with `== null`.
- `Awake` of one object can come before or after that of another. Take your own parts in `Awake`, others' in `Start`.
- Read input in `Update`, move bodies in `FixedUpdate`. Everything that moves by itself counts `Time.deltaTime`.
- From 6000.7 pressing Play doesn't load the code again, so `static` fields keep what they had. Set them back in a method with
  `[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]`.
- A ScriptableObject that the game changes while it plays in the editor stays changed. Work on a copy: `Instantiate(settings)`.
- An event that isn't let go of (`-=` in `OnDisable`) calls into objects that are gone.
