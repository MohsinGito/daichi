## In Godot

A screen is a `.tscn` of its own in `ui/`: a `CanvasLayer` with a `Control` that fills it (`anchors_preset = 15`, `anchor_right = 1.0`,
`anchor_bottom = 1.0`), and in that a container (`CenterContainer`, `VBoxContainer`, `MarginContainer`) that places the rest. The main
scene has all of them in it, hidden; code only shows, hides and fills them, and gets told by their signals.

- **One theme** for all: `ui/theme.tres`, said once in `project.godot` (`[gui] theme/custom="res://ui/theme.tres"`). Font, sizes, colours and
  button boxes are there; another kind of button is a type variation (`theme_type_variation = &"QuietButton"`).

```
[gd_resource type="Theme" format=3]

[ext_resource type="FontFile" path="res://fonts/Xolonium-Regular.ttf" id="1"]

[sub_resource type="StyleBoxFlat" id="button"]
bg_color = Color(1, 0.79, 0.3, 1)
corner_radius_top_left = 22
corner_radius_top_right = 22
corner_radius_bottom_right = 22
corner_radius_bottom_left = 22
content_margin_left = 34.0
content_margin_right = 34.0

[resource]
default_font = ExtResource("1")
default_font_size = 32
Button/styles/normal = SubResource("button")
Button/styles/hover = SubResource("button")
Button/styles/pressed = SubResource("button")
Button/colors/font_color = Color(0.24, 0.16, 0.12, 1)
Button/font_sizes/font_size = 40
QuietButton/base_type = &"Button"
QuietButton/colors/font_color = Color(0.9, 0.9, 1, 1)
```

- Code finds a part by its unique name, so it may move: `unique_name_in_owner = true`, then `%Score.text = str(score)`.
- What isn't pressed lets taps through: `mouse_filter = 2`. A game's buttons don't take the keyboard: `focus_mode = 0`.
- To hold the game under a screen: `get_tree().paused = true`, with `process_mode = 2` on the screen, so that it goes on.
- The user moves a `Control` by its handles in Scene view only when no container places it.
