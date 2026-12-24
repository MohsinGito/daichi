extends RefCounted

const Playing := preload("../playing.gd")


func run(daichi, inputs: Dictionary) -> String:
	var main := await Playing.main(daichi)
	main.get_node(^"Player/Shape").set_deferred(&"disabled", inputs.on)
	return "Creeps go right through now" if inputs.on else "Creeps can hit again"
