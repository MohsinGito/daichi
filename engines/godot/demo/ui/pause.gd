extends CanvasLayer
## The game stands still behind it: this scene's `process_mode` lets it go on while the tree is paused.

signal title_pressed


func open() -> void:
	show()
	get_tree().paused = true


func close() -> void:
	hide()
	get_tree().paused = false


func _unhandled_input(event: InputEvent) -> void:
	if visible and event.is_action_pressed(&"pause"):
		close()
		get_viewport().set_input_as_handled()


func _on_title_pressed() -> void:
	close()
	title_pressed.emit()
