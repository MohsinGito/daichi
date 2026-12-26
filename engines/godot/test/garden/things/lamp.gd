extends Area3D

@export var warmth := Color(1, 0.78, 0.42)

var is_lit := false


func _ready() -> void:
	$Light.light_color = warmth
	$Light.visible = false


func _process(_delta: float) -> void:
	$Light.light_energy = Garden.numbers.data.values.lamp.energy


func light() -> void:
	if is_lit:
		return
	is_lit = true
	$Light.show()
	Garden.light(self)


func _on_body_entered(_body: Node3D) -> void:
	light()
