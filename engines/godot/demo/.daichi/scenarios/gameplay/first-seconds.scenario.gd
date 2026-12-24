extends RefCounted

const Round := preload("../shared/round.gd")


func run(daichi, _inputs: Dictionary) -> void:
	await Round.going(daichi, 0.0, 0, 0)
