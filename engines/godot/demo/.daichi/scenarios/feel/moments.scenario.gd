extends RefCounted

const Round := preload("../shared/round.gd")


func run(daichi, _inputs: Dictionary) -> void:
	var main := await _quiet(daichi)
	daichi.step("start", "A quiet field")
	daichi.step("do", "Three coins, one after another")
	await _coins(daichi, main, 3)
	daichi.step("moment", "A creep goes right by")
	await _pass(daichi, main, 62.0)


func coin(daichi, _inputs: Dictionary) -> void:
	await _coins(daichi, await _quiet(daichi), 3)


func close(daichi, _inputs: Dictionary) -> void:
	await _pass(daichi, await _quiet(daichi), 62.0)


func shield(daichi, _inputs: Dictionary) -> void:
	var main := await _quiet(daichi)
	main.towards_shield = int(Numbers.coins.for_shield) - 1
	await _coins(daichi, main, 1)


func broken(daichi, _inputs: Dictionary) -> void:
	var main := await _quiet(daichi)
	main.get_node(^"Player").has_shield = true
	for i in 6:
		Round.send(main)
	await _pass(daichi, main, 0.0)


## A round where nothing comes by itself.
func _quiet(daichi) -> Main:
	var main := await Round.going(daichi, 5.0, 12, 0)
	main.get_node(^"CreepTimer").stop()
	main.get_node(^"CoinTimer").stop()
	return main


func _coins(daichi, main: Main, count: int) -> void:
	for i in count:
		main.drop_coin(main.get_node(^"Player").position)
		await daichi.frames(20)


## A creep flies by at this distance, and is past.
func _pass(daichi, main: Main, distance: float) -> void:
	var player: Player = main.get_node(^"Player")
	var before := main.score
	var creep := main.send_creep()
	creep.position = player.position + Vector2(-260.0, -distance)
	creep.kind = &"fly"
	creep.heading = 0.0
	creep.speed = 420.0
	creep._go()
	await daichi.until(func() -> bool: return main.score > before + 1 or not player.has_shield and distance == 0.0, "the creep to go by")
	await daichi.frames(6)
