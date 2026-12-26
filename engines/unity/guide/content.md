### In Unity

None of this can be opened in Daichi yet, since it can't run the game. The user changes things by hand in Unity:

- **A thing that is used more than once is a prefab**, with its parts laid out in it, not built in `Awake`. What code makes can't be moved by hand.
- **What is worth trying is a field in the Inspector** (the `daichi-config` skill).
- Parts have names people understand (`Lamp`, `PauseButton`): the user reads them in the Hierarchy.
