# Building with Unreal Engine 5

**Daichi can't run an Unreal game yet.** The user plays it in Unreal. You work on its files, and on everything around it here.

What this guide says about Unreal is from Epic's own documentation (December 2026) and was **not tried** in Unreal. Where the project, or Unreal itself,
says something else, that is right.

## What there is in Daichi for this game

| Works as in any game | |
|---|---|
| This chat, Code, Design, Directions, Releases, Study | nothing differs |
| Assets | the pictures, sounds and models that lie in the game's folder as `.png`, `.wav`, `.fbx`… What is in `Content/` is Unreal's own kind of file (`.uasset`): Daichi can't look into it |
| Animation | a character can be made, and goes out as pictures (the `daichi-animation` skill) |

| Not here | Instead |
|---|---|
| Play, with Scenarios, Actions, Configs, Moments, Scenes; `daichi link`, `daichi show scene:…` | the user presses Play in Unreal |
| Testing, Retention | Unreal's own tests (the `daichi-test` skill) |
| Build | Unreal makes the builds (the `daichi-build` skill) |

So **don't write** `.daichi/scenarios/`, `.daichi/actions/`, `*.tuning.json` or `*.scene.json`: nothing would ever read them. Other skills
talk about them; that is for games Daichi runs. In your last message leave out Configs and Scenarios, and let **Try it** say which
level to open in Unreal, what to press, and what to look at.

## Daichi's words here

| Daichi | In Unreal |
|---|---|
| Scene | a level, `.umap` |
| Actor | a Blueprint, often on top of a C++ class |
| Screen | a Widget Blueprint (UMG) |
| Config | a property shown in Unreal's Details, or a Data Asset (the `daichi-config` skill) |
| Moment | a function that plays it: Niagara, a camera shake, a sound |

## The project

- The folder with `<Name>.uproject` is the project. It can be one or two folders below the game's top. `EngineAssociation` in it is the version
  (`daichi engine` says it too), or a long number when the engine was built from source. Only a person changes it.
- `Source/<Name>/` is the C++, each module with a `.Build.cs`. A project without `Source/` is made of Blueprints alone: say so before you add C++, since the user then
  needs a compiler.
- `Config/Default*.ini` are its settings, `Plugins/` its plugins, `Content/` everything made in the editor.
- `Binaries/`, `DerivedDataCache/`, `Intermediate/` and `Saved/` Unreal fills by itself: don't read, search or change them.
- Names say what a thing is. C++: `A` for an Actor, `U` for another object, `F` for a plain struct, `E` for an enum, `b` for true or false. In `Content/`: `BP_`, `WBP_` (a
  screen), `M_`, `MI_`, `T_` (a texture), `SM_`, `SK_`. Stay with what the project does.

## What you write, and what Unreal writes

- **You:** C++ (`.h`, `.cpp`), `.Build.cs`, `.Target.cs`, `.ini`, `.uproject`, `.uplugin`, `.csv` and `.json` for Data Tables, Python for the editor, and the pictures and
  sounds to bring in.
- **Unreal:** `.uasset` and `.umap`. They aren't text. Never write, copy, move, rename or delete them as files: they point at each other by path, and only the
  editor mends that.
- So put rules and numbers in C++ classes, and let small Blueprints on top of them hold what is chosen by eye: the mesh, the sound, the colour. Then you can
  do most of it, and the user can still change the rest.
- Pictures and sounds to bring in stay beside `Content/`, in `Art/` and `Audio/` for example. Importing makes Unreal's own copy; the file you brought stays the source.

## Reaching Unreal

First ask where the engine is: a program only the user installs, after accepting Epic's licence. **Never download the engine or its source, and never accept anything for
them.** Nothing there? Say so and go on without it.

**Compiling**, from the engine's folder, with the editor closed (the target is the project's name with `Editor` behind it):

```sh
Engine/Build/BatchFiles/Build.bat -Target="LanternRunEditor Win64 Development" -Project="C:/Games/LanternRun/LanternRun.uproject"
```

On Linux and macOS the script is `Linux/Build.sh` or `Mac/Build.sh` in the same folder, and the platform `Linux` or `Mac`. The editor that is open can take in changed function bodies by
itself (Live Coding, Ctrl+Alt+F11). After a new `UPROPERTY`, `UFUNCTION` or class, close it, compile, and open it again.

**What is in `Content/`** needs the editor:

- From 5.9 Unreal has a server for agents, Unreal MCP (experimental): the plugins **Unreal MCP** and **All Toolsets**, which the user turns on. It is at
  `http://127.0.0.1:8000/mcp` while the editor is open. Begin with `list_toolsets`, then `describe_toolsets`. One call at a time.
- In any version Python can do much of it: `UnrealEditor-Cmd <Name>.uproject -run=pythonscript -script=<file>` runs a script without the editor's window and
  ends. Use `unreal.EditorAssetLibrary` and `unreal.AssetTools`, never Python's own file functions, on what is in `Content/`. Python runs in the editor only, never in the game.
- One editor for one project. If the user has it open, work through that one or ask. What isn't saved is lost: save after each change.

**Without the engine** nothing here compiles your code. Keep each change small, read what you call instead of guessing its name, and say plainly in your last message that
it wasn't compiled or played.

## What goes wrong

- A pointer to an Unreal object without `UPROPERTY()` above it can be emptied by the garbage collector in the middle of a game: `UPROPERTY() TObjectPtr<UWallet> Wallet;`.
- `#include "Thing.generated.h"` is the last include of a header, and `GENERATED_BODY()` the first line in the class.
- A class that another module uses needs `<NAME>_API` before its name, and its module in `PublicDependencyModuleNames` of that `.Build.cs`.
- A value set in a C++ constructor only counts for new objects: a Blueprint or a level that set it itself keeps its own.
- A property or class with a new name loses what was saved under the old one, unless `Config/DefaultEngine.ini` has a redirect (`[CoreRedirects]`).
- `Tick` runs for every actor that has it, each frame. Use a timer or an event, and turn it off where it isn't needed (`PrimaryActorTick.bCanEverTick = false`).
- The first start after a change to materials can take many minutes while shaders compile. That isn't a hang.
