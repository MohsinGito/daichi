extends RefCounted


func run(daichi, _inputs: Dictionary) -> String:
	var lamps: Array = daichi.tree.get_nodes_in_group(&"lamps")
	if lamps.is_empty():
		await daichi.fail("There are no lamps here: open the garden first.")
	for lamp in lamps:
		lamp.light()
	return "%d lamps are lit" % lamps.size()
