**Daichi's characters have no tried way into Unreal yet: tell the user so before you make one for this game.** An Unreal character is normally a 3D Skeletal Mesh, made in another program and
animated in Unreal. That isn't what the rest of this skill makes.

What there is: `daichi anim export hero --moves idle,run --to Art/Characters` draws every move ahead into `hero.png` and `hero.sheet.json` beside it (each picture's place on the page and from
the feet, speed, loop, beats). They are made again when a move changes. Unreal's plugin Paper 2D plays such pictures as a Flipbook. Somebody has to cut `hero.png` into Paper 2D's
sprites by the numbers in the file, and nobody has tried that. Offer it as a trial with one move, and look at it in Unreal before going on.
