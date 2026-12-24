extends RefCounted


func run(daichi, _inputs: Dictionary) -> String:
	var creeps: Array = daichi.tree.get_nodes_in_group(&"creeps")
	for creep: Node in creeps:
		creep.queue_free()
	return "%d creeps gone" % creeps.size()
