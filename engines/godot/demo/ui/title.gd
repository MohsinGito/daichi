extends CanvasLayer
## The first screen.

signal start_pressed


func open() -> void:
	%Best.text = "Best: %d" % Save.best
	%Best.visible = Save.best > 0
	show()


func _on_start_pressed() -> void:
	start_pressed.emit()
