### In Godot

The user opens every `.tscn` of the project in Play › Scenes: a level, a character, a popup, each alone, with nothing in it running.
They move, turn and resize its nodes and change their values, and Daichi writes that into the file. So:

- **A thing is a scene** with its nodes laid out in it. What `_ready()` builds or places isn't seen there, and can't be moved.
- **A value to play with is exported**: `@export var warmth := Color.WHITE` shows as a box on every placed copy.
- Nodes have names people understand (`PauseButton`, `Shield`), since the user reads them in a list.
- A placed scene can be another in one place: that value stands in the scene that places it.
