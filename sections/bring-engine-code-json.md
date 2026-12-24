# Writing changed values back: `code.json`

For an engine whose objects are made by JavaScript or TypeScript. The user picks a thing, changes X from 40 to 60, and the `40` in the game's own code becomes `60`. It takes three things:

1. **The line that made it**, in `tree`: `source: { code: "src/scenes/Level.ts:2:14" }`. The kit finds it: call `madeHere(thing)` from `@daichi/kit` while the game's code makes the thing (from an event of the
   engine that comes at once, or a function of it you wrap: "add to the scene"), and `madeBy(thing)` gives the line, or nothing for what the engine made itself.
2. **`code.json`**, below: how such a line is written. `key` in `props` is the name of the value there.
3. **`set(id, key, value)`**: shows it in the running game.

Try it with `daichi link set <id> x 60`: your copy shows it, and it says where the app would write it, or why it can't. The writing itself is the user's, in the app. A value that isn't a plain number or word in the code, or that `code.json` doesn't name, stays text in the app.

## How it is written

Daichi reads a game's code with it: which line made the thing you drag, where its X
stands there, which pictures, sounds and scenes the code names, and which words the player sees. Each entry is a line of that code, with a name where the value is:

```json
{
  "make": [
    "add.image|sprite(x, y, texture, frame)",
    "add.text(x, y, text, { fontSize, color })",
    "make.*({ x, y, key: texture })",
    "new Image(_, x, y, texture)",
    "add.existing(made)"
  ],
  "set": [".setX(x)", ".setScale(scaleX, scaleY = scaleX)", ".x = x"],
  "chains": true,
  "loads": ["load.image(texture)", "load.pack(_)", "new Scene({ key: scene })"],
  "uses": ["scene.start|launch(scene)"]
}
```

| List | Lines that |
|---|---|
| `make` | make an object |
| `set` | set a value on one: a call, or an assignment |
| `loads` | give a `texture`, `sound` or `scene` its name. Daichi says "no code loads it" only for the kinds named here. A line that names nothing (`load.pack(_)`) loads pictures and sounds the code doesn't list |
| `uses` | use one by its name, besides the lines in `make` and `set` |

`"chains": true` when every call in `set` gives the object back: then Daichi writes `.setAngle(45)` behind the line that makes it, for a value it doesn't set yet.

How a line is written:

- **The name** is the end of the name in the code: `add.image` fits `this.add.image` and `scene.physics.add.image`. `image|sprite` is one of these, `*` any. A dot in front (`.setX`) means on an object.
- **A name in the brackets** says what stands there. It is the name the object's value has in the Inspector (`x`, `scaleX`, `fillColor`). Some mean something to Daichi itself: `x`, `y` and `z`
  (the place), `text` (words the player sees), `texture`, `sound` and `scene`.
- `_` is something else. `scaleY = scaleX`: left out, it is the same as `scaleX`. `{ x, key: texture }`: an object written out there, with these keys, also one in another.
- `made` is an object made before: `add.existing(made)` is about the `new …` in that variable.
- **Only what stands in the line itself.** A place made there, `new Camera(name, new Vector3(1, 2, 3))` or `box.position = new Vector3(1, 2, 3)`, can't be written with names inside it: leave a `_`, and say in the guide that games
  which write `box.position.set(1, 2, 3)` or `box.position.x = 1` can be changed from Daichi.
- An object that comes from a function of the engine (`Button.create(…)`, `MeshBuilder.CreateBox(name, { size })`) is made at that line: call `madeHere` in that function, and give it a line in `make`. `made` is only for a variable with `new …`.
- The first line that fits counts, so write the special ones above the general ones. A line with `{ … }` doesn't fit a call with a plain value there, nor the other way round.
- `super(…)` in a class that extends the engine's `Scene`, also by way of the game's own classes, is `new Scene(…)`.

Other engines read the same way. PixiJS: `new Sprite(texture)`, `Sprite.from(texture)`, `new Text({ text, style: { fontSize, fill: color } })`, `addChild(made)`; `.position.set(x, y = x)`, `.scale.set(scaleX, scaleY = scaleX)`,
`.x = x`, `.text = text`; `Assets.load(texture)`. Three.js: `new Mesh(_, _)`, `add(made)`; `.position.set(x, y, z)`, `.position.x = x`, `.scale.setScalar(scaleX, scaleY = scaleX, scaleZ = scaleX)`; `TextureLoader.load(texture)`.
Neither chains, so a value the code doesn't set yet stays as it is.
