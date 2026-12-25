extends Node3D
## One garden. Escape holds it: the menu over it goes on while the tree is paused.


func _ready() -> void:
	Garden.lamp_lit.connect(_count.unbind(1))
	_count()


func _count() -> void:
	%Count.text = "%d of %d lamps" % [Garden.lit, get_tree().get_node_count_in_group(&"lamps")]


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed(&"ui_cancel"):
		hold()


func hold() -> void:
	%Held.show()
	get_tree().paused = true


func _on_go_on_pressed() -> void:
	%Held.hide()
	get_tree().paused = false
