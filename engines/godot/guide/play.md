## A place, in Godot

A level is a `.tscn`: its ground, what stands in it (each an instanced scene), where the player starts (a `Marker2D`), a `Path2D` for what
moves along it. The user sees it in Play › Scenes and moves things there.

```
[ext_resource type="PackedScene" path="res://things/lamp.tscn" id="3"]

[node name="Lamps" type="Node3D" parent="."]

[node name="West" parent="Lamps" instance=ExtResource("3")]
transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, -4, 0, -1)
```

In 2D that is `position = Vector2(120, 40)`. Many of the same are easier to find under one plain node (`Lamps`) and in a group
(`groups=["lamps"]` on the scene's top): `get_tree().get_nodes_in_group(&"lamps")`.

Seen from above, who stands lower is in front: `y_sort_enabled = true` on the node that holds them, and on each group inside it. A thing's
origin is then at its feet.

An evening: a `CanvasModulate` with a dark colour, a `PointLight2D` with a round soft `texture` (a `GradientTexture2D`, `fill = 1`) at each
lamp, and for what shines by itself a `CanvasItemMaterial` with `light_mode = 1`. A `CanvasLayer` stays as bright as it is.

From one level to the next: `get_tree().change_scene_to_file("res://levels/two.tscn")`; what must last is in an autoload.
