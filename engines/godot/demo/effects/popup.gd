class_name Popup2D
extends Label
## A few words that rise and are gone.


func open(what: String, at: Vector2, color: Color) -> void:
	text = what
	modulate = color
	reset_size()
	pivot_offset = size / 2.0
	var room := get_viewport_rect().size - size
	position = (at - size / 2.0).clamp(Vector2(8, 8), room - Vector2(8, 8))
	scale = Vector2.ONE * 0.4
	var tween := create_tween()
	tween.tween_property(self, ^"scale", Vector2.ONE, 0.25).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tween.parallel().tween_property(self, ^"position:y", position.y - 46.0, 0.8).set_ease(Tween.EASE_OUT)
	tween.parallel().tween_property(self, ^"modulate:a", 0.0, 0.3).set_delay(0.5)
	tween.tween_callback(queue_free)
