extends Node
## Every number that is tuned, from `dodge.tuning.json`: `Numbers.player.speed`. Read one where it
## is used, not once at the start: then a change counts at once.

var _file: JSON = preload("res://dodge.tuning.json")

var player: Dictionary:
	get:
		return _file.data.values.player
var creeps: Dictionary:
	get:
		return _file.data.values.creeps
var coins: Dictionary:
	get:
		return _file.data.values.coins
