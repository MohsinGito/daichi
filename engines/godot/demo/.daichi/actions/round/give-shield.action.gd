extends RefCounted

const Playing := preload("../playing.gd")


func run(daichi, _inputs: Dictionary) -> String:
	var main := await Playing.main(daichi)
	main.get_node(^"Player").has_shield = true
	return "One hit is safe now"
