extends RefCounted

const Round := preload("../shared/round.gd")


func run(daichi, inputs: Dictionary) -> void:
	Save.best = int(inputs.best)
	var main := await Round.going(daichi, 40.0, int(inputs.score), 4)
	# A creep right on the player: the game itself does the rest.
	var creep := main.send_creep()
	creep.position = main.get_node(^"Player").position
	await daichi.until(func() -> bool: return main.get_node(^"Result").visible, "the score")
	await daichi.settled()
