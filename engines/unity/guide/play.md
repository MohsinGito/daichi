## A place, in Unity

A level is a `.unity` scene that the user lays out from prefabs: a ground, where the player starts (an empty object with a name), what stands in it. You
write the scripts and say which prefab goes where, or place them through `unity command` (the `daichi-engine` skill). There are no Scenarios here. Two things
make a place easy to get to all the same:

- Each scene plays when it is opened by itself, not only when the game came through the title. What must be there first (the save, the sound) makes itself.
- What it starts with ("wave 5, full health") is a field on one object, which the user sets before pressing Play.
