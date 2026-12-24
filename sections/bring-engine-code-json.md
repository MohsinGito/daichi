# Writing changed values back: `code.json`

For an engine whose objects are made by JavaScript or TypeScript. The user picks a thing, changes X from 40 to 60, and the `40` in the game's own code becomes `60`. It takes three things:

1. **The line that made it**, in `tree`: `source: { code: "src/scenes/Level.ts:2:14" }`. The kit finds it: call `madeHere(thing)` from `@daichi/kit` while the game's code makes the thing (from an event of the
   engine that comes at once, or a function of it you wrap: "add to the scene"), and `madeBy(thing)` gives the line, or nothing for what the engine made itself.
   From inside a constructor or a function the engine or a library calls too, name it, `madeHere(thing, [Sprite, Container])`: then the line is the one in the game that called it, and what a library makes for itself has none.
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

How a line is written:

- **The name** is the end of the name in the code: `add.image` fits `this.add.image` and `scene.physics.add.image`. `image|sprite` is one of these, `*` any. A dot in front (`.setX`) means on an object.
- **A name in the brackets** says what stands there. It is the name the object's value has in the Inspector (`x`, `scaleX`, `fillColor`). Some mean something to Daichi itself: `x`, `y` and `z`
  (the place), `text` (words the player sees), `texture`, `sound` and `scene`.
- `_` is something else. `scaleY = scaleX`: left out, it is the same as `scaleX`. `{ x, key: texture }`: an object written out there, with these keys, also one in another.
- `made` is an object made before: `add.existing(made)` is about what that variable or field (`this.hero`) holds. `made.addComponent(_)`: the thing in front of the dot is meant.
- An object that comes from a function of the engine (`Button.create(…)`, `MeshBuilder.CreateBox(name, { size })`) is made at that line: call `madeHere` in that function, and give it a line in `make`.
- The first line that fits counts, so write the special ones above the general ones. A line with `{ … }` doesn't fit a call with a plain value there, nor the other way round. In `set`, each line that fits says what it knows.
- `super(…)` in a class that extends the engine's `Scene`, also by way of the game's own classes, is `new Scene(…)`.

- `"passes": ["addChild"]` beside the lists: this call gives back the object it is handed first, so in `const box = world.addChild(new Box())` the variable is the box. Not for one that gives back something else, as Three.js's `add` does.

What may stand where a value does:

| In a line | In the code |
|---|---|
| `.position = new Vector3(x, y, z)`, `new PointLight(_, new Vector3(x, y, z))` | a place made right there |
| `.color = Color3.FromHexString(color)`, `.position = [x, y, z]` | a call, a list |
| `.color = new Color3(color.r, color.g, color.b)` | a colour in three parts from 0 to 1. In the Inspector it is `color`, one value like `#ff8800` |
| `.position = Vector3.Zero()` | nothing is set by it: a value can still be added behind it |
| `.scale = scaleX\|scaleY` | one value that is both |
| `.addComponent("element", { text })` | only where that very word stands |
| `.addComponent(*, { *: *.* })`, `.*.* = *.*` | `*` is any word or key. The `*` in the name of a value are the words found, in order: `light.intensity` for `addComponent("light", { intensity: 2 })` |
| `.material = made`, `{ material: made }` | an object of its own that belongs to the thing. What the code sets on it is the thing's: `.material.alpha = alpha` fits `paint.alpha = 0.5` |

What Daichi adds, for a value the code doesn't set yet. It stays on a line that is there, and only where a line above has it as a plain value (`.position.x = x`, not `new Vector3(…)`: the file may not know that name):

- `"chains": true` says that every call in `set` gives the object back: then `.setAngle(45)` is written behind the call that makes it. `"chains": ["rect", "fill"]`: only these do, so Daichi reads on behind them and writes none.
- A key goes into the `{ … }` the call has: `{ type: "point", range: 20 }`.
- Else it is a statement behind the last one about it: `box.position.y = 1; box.position.x = 5;`. A call with several values has the number the engine starts with for each, `.setLocalScale(scaleX = 1, scaleY = 1, scaleZ = 1)`: Daichi writes what the game shows for the others.
- Without a variable to say it on, the call gets a `{ … }`: `addChild(new Box({ x: 5 }))`. So name in such a line only classes that take one, not `new *`: a class of the game may ignore it.

What Daichi can change there is a plain number (`-Math.PI / 4` too), a word, a colour, or a `const` that is one. `box.position = spawn`, a material that came as a parameter, two things in one `addChild(a, b)`: that stays text.

Other engines read the same way. PixiJS: `new Sprite(texture)`, `Sprite.from(texture)`, `new Text({ text, style: { fontSize, fill: color } })`, `addChild(made)`; `.position.set(x, y = x)`, `.x = x`, `.scale = scaleX|scaleY`; `Assets.load(texture)`.
Three.js: `new Mesh(_, _)`, `add(made)`; `.position.set(x, y, z)`, `.position.x = x`; `TextureLoader.load(texture)`. PlayCanvas: `new Entity(_)`, `addChild(made)`; `.setLocalPosition(x = 0, y = 0, z = 0)`, `.addComponent(*, { *: *.* })`.
