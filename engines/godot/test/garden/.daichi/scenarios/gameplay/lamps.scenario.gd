extends RefCounted

const Way := preload("../garden.gd")


func run(daichi, inputs: Dictionary) -> void:
	await Way.open(daichi)
	for lamp in daichi.tree.get_nodes_in_group(&"lamps").slice(0, int(inputs.lit)):
		lamp.light()
