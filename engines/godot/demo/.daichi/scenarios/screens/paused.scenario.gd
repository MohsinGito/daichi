extends RefCounted

const Round := preload("../shared/round.gd")


func run(daichi, _inputs: Dictionary) -> void:
	var main := await Round.going(daichi, 20.0, 31, 5)
	await daichi.tap(main.get_node(^"Hud/PauseButton"))
	await daichi.until(func() -> bool: return daichi.tree.paused, "the game to pause")
