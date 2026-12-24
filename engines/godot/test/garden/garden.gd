extends Node
## What lasts from one scene to the next, and the way between them.

signal lamp_lit

var numbers: JSON = preload("res://garden.tuning.json")

var lit := 0


## Reads the next scene on another thread where the page has them, then goes there.
func go(path: String) -> void:
	get_tree().paused = false
	lit = 0
	if OS.has_feature("threads"):
		var reader := Thread.new()
		reader.start(func() -> Resource: return load(path))
		while reader.is_alive():
			await get_tree().process_frame
		get_tree().change_scene_to_packed(reader.wait_to_finish())
	else:
		get_tree().change_scene_to_file(path)


func light(lamp: Node3D) -> void:
	lit += 1
	lamp_lit.emit(lamp)
