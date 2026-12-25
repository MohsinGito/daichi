extends Node
## What stays when the game is closed.

const FILE := "user://save.cfg"

var best := 0


func _ready() -> void:
	var file := ConfigFile.new()
	if file.load(FILE) == OK:
		best = file.get_value("score", "best", 0)


## Keeps a round's score when it is the best so far, and says whether it is.
func score(points: int) -> bool:
	if points <= best:
		return false
	best = points
	var file := ConfigFile.new()
	file.set_value("score", "best", best)
	file.save(FILE)
	return true
