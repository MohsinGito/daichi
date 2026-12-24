extends RefCounted

const Way := preload("../garden.gd")


func run(daichi, _inputs: Dictionary) -> void:
	await Way.open(daichi)
	await daichi.hold(&"ui_cancel")
	await daichi.until(func() -> bool: return daichi.tree.paused, "the garden to stand still")
