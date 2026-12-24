## In an Unreal game

The Build tab wraps web games, and can't build an Unreal game: no targets here, and none of the commands above. The user builds in Unreal (Platforms › Package Project). From the engine's
folder, when the user asked for a build:

```sh
Engine/Build/BatchFiles/RunUAT.bat BuildCookRun -project=<path to the .uproject> -clientconfig=Shipping -build -cook -stage -package
```

`RunUAT.sh` on Linux and macOS. For anything more than that Epic's advice is a profile in the Project Launcher: its Output Log then shows the whole command to use.
