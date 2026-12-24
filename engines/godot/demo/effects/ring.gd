extends Node2D
## A soft ring that breathes: the shield around the player.

@export var radius := 46.0
@export var color := Color.WHITE

var _age := 0.0


func _process(delta: float) -> void:
	if visible:
		_age += delta
		queue_redraw()


func _draw() -> void:
	var now := radius + sin(_age * 5.0) * 2.0
	draw_circle(Vector2.ZERO, now, Color(color, 0.18))
	draw_arc(Vector2.ZERO, now, 0.0, TAU, 48, color, 4.0, true)
