extends CanvasLayer
## How a round went.

signal again_pressed
signal title_pressed


func open(score: int, best: int, is_best: bool) -> void:
	%Best.text = "Your best so far!" if is_best else "Best: %d" % best
	%Panel.scale = Vector2.ONE * 0.8
	%Panel.modulate.a = 0.0
	show()
	%Panel.pivot_offset = %Panel.size / 2.0
	var tween := create_tween()
	tween.tween_property(%Panel, ^"scale", Vector2.ONE, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tween.parallel().tween_property(%Panel, ^"modulate:a", 1.0, 0.15)
	tween.parallel().tween_method(_count, 0, score, minf(0.2 + score * 0.02, 0.9))


func _count(shown: int) -> void:
	%Score.text = str(shown)


func _on_again_pressed() -> void:
	again_pressed.emit()


func _on_title_pressed() -> void:
	title_pressed.emit()
