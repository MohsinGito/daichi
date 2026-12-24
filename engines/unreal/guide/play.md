## A place, in Unreal

A level is a `.umap` that the user lays out from Blueprints: a ground, a `Player Start`, what stands in it. You write the classes and say which one goes where, or place them
through the editor (the `daichi-engine` skill). There are no Scenarios here. Two things make a place easy to get to all the same:

- Each level plays when it is opened by itself, not only when the game came through the title. What must be there first (the save, the sound) is in the Game Instance.
- What it starts with ("wave 5, full health") is a property of the Game Mode or of one actor, which the user sets before pressing Play.
