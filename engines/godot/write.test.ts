import { expect, test } from "vitest";
import { placeOf, written } from "./write.mjs";

const SCENE = `[gd_scene load_steps=3 format=3 uid="uid://cb1"]

[ext_resource type="Script" path="res://main.gd" id="1_0r6n5"]

[sub_resource type="Curve2D" id="1"]
_data = {
"points": PackedVector2Array(0, 0, 0, 0, 0, 0)
}

[node name="Main" type="Node"]
script = ExtResource("1_0r6n5")

[node name="Player" parent="." instance=ExtResource("2")]

[node name="Panel" type="Control" parent="."]
layout_mode = 3
offset_left = 4.0

[node name="Score" type="Label" parent="Panel"]
offset_left = 1.0
text = "a \\"b]\\"
[node name=\\"Score\\" parent=\\"Panel\\"]"
horizontal_alignment = 1

[connection signal="hit" from="Player" to="." method="game_over"]
`;
const ORDER = [
  "layout_mode",
  "offset_left",
  "position",
  "rotation",
  "text",
  "horizontal_alignment",
];
const change = (place: string, ...values: [string, string | null][]) =>
  written(SCENE, place, { values, order: ORDER });

test("a node is known by its path", () => {
  expect(placeOf('node name="Main" type="Node"')).toBe(".");
  expect(placeOf('node name="Player" parent="." instance=ExtResource("2")')).toBe("Player");
  expect(placeOf('node name="Score" type="Label" parent="Panel/In"')).toBe("Panel/In/Score");
});

test("a value is changed where it stands, and nothing else", () => {
  expect(change("Panel", ["offset_left", "12.5"])).toBe(
    SCENE.replace("offset_left = 4.0", "offset_left = 12.5"),
  );
  expect(change("Panel/Score", ["text", '"new"'])).toBe(
    SCENE.replace(/text = "a[\s\S]*?Panel\\"\]"/, 'text = "new"'),
  );
});

test("one that isn't there goes where Godot writes it", () => {
  expect(change("Player", ["position", "Vector2(1, 2)"])).toBe(
    SCENE.replace(
      'instance=ExtResource("2")]',
      'instance=ExtResource("2")]\nposition = Vector2(1, 2)',
    ),
  );
  expect(change("Panel/Score", ["rotation", "0.5"])).toBe(
    SCENE.replace("offset_left = 1.0", "offset_left = 1.0\nrotation = 0.5"),
  );
  expect(change("Panel", ["text", '"x"'], ["rotation", "1.0"])).toContain(
    'offset_left = 4.0\nrotation = 1.0\ntext = "x"\n\n[node name="Score"',
  );
});

test("one that needn't be said any more is taken out", () => {
  expect(change("Panel", ["layout_mode", null], ["rotation", null])).toBe(
    SCENE.replace("layout_mode = 3\n", ""),
  );
});

test("a node that is gone is said", () => {
  expect(() => change("Enemy", ["position", "Vector2(0, 0)"])).toThrow("no Enemy in it");
});
