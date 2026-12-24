extends Object

## A round that has gone on for `seconds`: the player in the middle, creeps on their way all over the field.
static func going(daichi, seconds: float, score: int, creeps: int) -> Main:
	var main: Main = await daichi.open()
	await daichi.tap(main.get_node(^"Title/Screen/Lines/Start"))
	await daichi.until(func() -> bool: return main.phase == Main.Phase.PLAYING, "the round to start")
	main.seconds = seconds
	main.score = score
	for i in creeps:
		send(main)
	return main


## A creep that came in a while ago, and that doesn't end the round right after it began.
static func send(main: Main) -> void:
	var player: Vector2 = main.get_node(^"Player").position
	var room := main.get_viewport_rect().size
	for attempt in 40:
		var creep := main.send_creep()
		creep.position += Vector2.from_angle(creep.heading) * randf_range(0.25, 0.7) * room.length()
		var soon := creep.position + Vector2.from_angle(creep.heading) * creep.speed * 2.0
		var nearest := Geometry2D.get_closest_point_to_segment(player, creep.position, soon)
		if main.get_viewport_rect().has_point(creep.position) and nearest.distance_to(player) > 120.0:
			return
		creep.free()
