extends RefCounted

const Playing := preload("../playing.gd")


func run(daichi, inputs: Dictionary) -> String:
	var main := await Playing.main(daichi)
	main.score += int(inputs.amount)
	return "Score: %d" % main.score
