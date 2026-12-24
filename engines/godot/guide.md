# Building with Godot 4

The game is a normal Godot project in GDScript, 4.3 or newer. What the other skills say about TypeScript, `run(game, daichi)`,
a content loader, or files such as `<id>.scene.json` is for other engines: here a scene is a `.tscn` and code is a `.gd`.

## Daichi's words here

| Daichi | In Godot |
|---|---|
| Scene (Play › Scenes) | every `.tscn`: a level, a character, a popup. The user opens each by itself, and what they move there is written into the file |
| Actor | a `.tscn` that is placed or instanced: `creep.tscn` with `creep.gd` beside it |
| Screen | a `.tscn` whose top is a `CanvasLayer` or a `Control` |
| Moment | a function that plays it: a tween, one-shot particles, a camera shake, a sound |
| Config | a number in `<id>.tuning.json`, read where it is used |
| Scenario, Action | a small `.ts` file with the words, and a `.gd` with the same name beside it that does it |

## A good shape

```
project.godot        the main scene, autoloads, the Input Map, the theme for all screens
game/main.tscn .gd   the whole round; starts, ends, sends things in, counts
game/player.tscn .gd one thing, one scene, its script beside it, with the same name
ui/title.tscn .gd    one screen each; ui/theme.tres is the look of them all
effects/             particles, shaders, the camera's shake
autoload/            what lasts from scene to scene: the numbers, the save, the sound
art/ sounds/ fonts/  lower case names: the web cares about case, a PC may not
```

- A node calls down to its children and tells those above by a signal. What everybody needs is an autoload.
- **Lay things out in the `.tscn`, don't build them in code.** Then the user can move, resize and recolour them. Code makes only what
  comes and goes: bullets, enemies, pop-ups, each from a scene of its own (`const CREEP := preload("res://game/creep.tscn")`).
- Give types (`var speed: float`, `-> void`): a wrong name is then found when the script is read, not in the middle of a game.
- Timers are `Timer` nodes, what moves and ends is a `Tween`, a level's path is a `Path2D`. Everything moves by `delta`.
- Let the game begin at any moment: `start_round()`, and variables that can be set (`main.score = 80`). A Scenario needs it.

A new game begins with `project.godot` at the top of the folder. By hand it needs no more than this:

```
config_version=5

[application]
config/name="Lantern Run"
run/main_scene="res://game/main.tscn"
config/features=PackedStringArray("4.3")

[autoload]
Numbers="*res://autoload/numbers.gd"

[display]
window/size/viewport_width=720
window/size/viewport_height=1280
window/stretch/mode="canvas_items"
window/stretch/aspect="expand"

[gui]
theme/custom="res://ui/theme.tres"

[input]
jump={
"deadzone": 0.2,
"events": [Object(InputEventKey,"physical_keycode":32), Object(InputEventJoypadButton,"button_index":0)]
}

[input_devices]
pointing/emulate_touch_from_mouse=true

[rendering]
renderer/rendering_method="gl_compatibility"
renderer/rendering_method.mobile="gl_compatibility"
```

(`32` is the space bar; the arrows left, up, right, down are 4194319 to 4194322. Put the same width and height in `design` of `.daichi/project.json`.)

Writing a `.tscn` by hand: leave out `uid=` and `unique_id=`, use `path="res://…"` and any short `id`. Godot adds the rest when the
user saves in its editor. In one that exists keep every other line letter for letter.

```
[gd_scene format=3]

[ext_resource type="Script" path="res://game/coin.gd" id="1"]
[ext_resource type="Texture2D" path="res://art/coin.svg" id="2"]

[sub_resource type="CircleShape2D" id="shape"]
radius = 30.0

[node name="Coin" type="Area2D" groups=["coins"]]
script = ExtResource("1")

[node name="Sprite" type="Sprite2D" parent="."]
texture = ExtResource("2")

[node name="Shape" type="CollisionShape2D" parent="."]
shape = SubResource("shape")

[connection signal="area_entered" from="." to="." method="_on_area_entered"]
```

## Run it and look

Daichi runs the game in a web page with the Godot that is installed on this PC. You start nothing and export nothing.

- `daichi link open --scenario <id>` opens a copy that is yours alone, `daichi link shot` pictures it, `daichi link things` lists its
  nodes. **Look at the picture after every change**; `daichi link open` again when a file changed (5 to 10 s, most of it the browser).
- `daichi show scene:villages.first` pictures `villages/first.tscn` alone, as the user sees it in Play › Scenes.
- `daichi link set <id> x 300` says whether the user can change that value by hand, and which file it goes into.
- A mistake in a script stands in what `open` prints and in Play › Console, with file and line: `SCRIPT ERROR: … at: name (res://game/main.gd:12)`.
  What Godot said while reading the files is in `daichi run logs client`.
- In the page of the user a changed script or scene is there after about a second; a new picture, sound or class name after two to four.
- Never run `godot` on the game's own folder, and don't write in `.godot/` or `.daichi/local/`. If the user has the project open in
  Godot's editor, it asks them to reload the files you changed: tell them so.

## Phones and the page

- Only the renderer `gl_compatibility` runs in a page. The stretch above shows more of the world on a long phone: place things by
  `get_viewport_rect().size` and by anchors.
- Touch: `InputEventScreenDrag` and `InputEventScreenTouch` in `_unhandled_input`, so buttons come first. The mouse
  does the same with the setting above. A button is at least 44 points high on the phone.
- Sound starts with the first click or key in a page. A page can't quit, and has no `user://` you can look into; `ConfigFile` there works.
- GDScript only: Godot can't put C# in a page. An add-on with native code needs web files of its own.

## What the user can change without you

In Scene view and the Inspector: place, turn, size, colours, texts, and every exported value of a node **that stands in a `.tscn`**. It
is written into that file, and can be undone. Numbers in a tuning file, live. Not: what code made or keeps setting, animations,
tile maps, themes, pictures. Those they do in Godot's editor, or ask you.

## What goes wrong

- `preload` of a file that isn't there, or a scene with a wrong `path`, stops the script that has it. The first error is the one to read.
- `:=` can't take its type from something untyped, such as a value of a tuning file: write `var speed: float = Numbers.player.speed`.
- Physics is busy inside `body_entered`: use `set_deferred(&"disabled", true)`, `add_child.call_deferred(x)`.
- `await` in a node that was freed never goes on. After `await`, ask `is_inside_tree()` when the scene may have changed.
- `Engine.time_scale` and `get_tree().paused` stay when the scene changes: set them back.
- A `Control` in a `Container` can't be moved: the container places it. Change its sizes, margins or order.
- A text that is drawn huge and shrunk is blurred: set `theme_override_font_sizes/font_size`, not `scale`.
