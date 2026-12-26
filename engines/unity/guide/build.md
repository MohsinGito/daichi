## In a Unity game

The Build tab wraps web games, and can't build a Unity game: no targets here, and none of the commands above. The user builds in Unity (File › Build Profiles). With `unity` on
this PC and the project open (the `daichi-engine` skill), `unity command build run --confirm true --output-path Builds/Game --wait` does it, when the user asked for a build.
