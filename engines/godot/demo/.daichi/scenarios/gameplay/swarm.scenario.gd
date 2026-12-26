extends RefCounted

const Round := preload("../shared/round.gd")


func run(daichi, inputs: Dictionary) -> void:
	var main := await Round.going(daichi, inputs.seconds, int(inputs.score), int(inputs.creeps))
	for i in 3:
		main.drop_coin()


## The button "Send more creeps".
func more(daichi, inputs: Dictionary) -> String:
	var main: Main = daichi.tree.current_scene
	for i in int(inputs.creeps):
		main.send_creep()
	return "%d more are coming" % int(inputs.creeps)
