extends RefCounted
## What a Scenario's and an Action's functions get as `daichi`: ways to drive the game and to wait
## for it. Each run has its own.

signal _never

var tree: SceneTree
## The script it runs.
var path: String
var _answer: JavaScriptObject


func _init(game: SceneTree, script: String, answer: JavaScriptObject) -> void:
	tree = game
	path = script
	_answer = answer


## The game's first scene (or the one at `scene`), new, as at a start. Autoloads keep what they hold.
func open(scene := "") -> Node:
	tree.paused = false
	Engine.time_scale = 1.0
	var old := tree.current_scene.get_instance_id() if tree.current_scene else 0
	if scene.is_empty():
		scene = ProjectSettings.get_setting("application/run/main_scene")
	if tree.change_scene_to_file(scene) != OK:
		await fail("the scene %s can't be opened" % scene)
	var there := func() -> bool:
		var now := tree.current_scene
		return now != null and now.get_instance_id() != old and now.is_node_ready()
	await until(there, "the scene %s" % scene)
	return tree.current_scene


## Names what comes next, so Daichi shows the Scenario as Start → Do → Moment: `kind` is "start", "do" or "moment".
func step(kind: String, label: String, details: Array[String] = []) -> void:
	if _answer:
		_answer.step(kind, label, JSON.stringify(details))


## Waits until `check` gives something true, looking every frame, and gives it. After `seconds` of the game's time the run fails with `what`.
func until(check: Callable, what: String, seconds := 30.0) -> Variant:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while true:
		var found: Variant = check.call()
		if found:
			return found
		if Time.get_ticks_msec() > end:
			await fail("waited %d seconds for %s" % [seconds, what])
		await frames()
	return null


## Waits this many frames.
func frames(count := 1) -> void:
	for i in count:
		await tree.process_frame
	if _answer == null:
		await _never


## Waits until no tween and no animation with an end plays any more.
func settled() -> void:
	var still := 0
	while still < 3:
		await frames()
		still = 0 if preload("host.gd").busy(tree) else still + 1


## Taps like a player: a place in the window, or the middle of a button or another node.
func tap(what: Variant) -> void:
	var at := await _place(what)
	for down: bool in [true, false]:
		_press(at, down)
		await frames(2)


## Drags a finger like a player, from one place or node to another: `await daichi.drag(Vector2(200, 900), %Chest)`.
func drag(from: Variant, to: Variant, seconds := 0.4) -> void:
	var start := await _place(from)
	var end := await _place(to)
	_press(start, true)
	var began := Time.get_ticks_msec()
	var last := start
	while last != end:
		await frames()
		var event := InputEventMouseMotion.new()
		event.button_mask = MOUSE_BUTTON_MASK_LEFT
		event.position = start.lerp(end, minf((Time.get_ticks_msec() - began) / (seconds * 1000.0), 1.0))
		event.global_position = event.position
		event.relative = event.position - last
		last = event.position
		Input.parse_input_event(event)
	await frames()
	_press(end, false)
	await frames()


## Where that is in the page.
func _place(what: Variant) -> Vector2:
	var at := Vector2.ZERO
	if what is Vector2:
		at = what
	elif what is Control:
		at = what.get_global_transform_with_canvas() * (what.size / 2.0)
	elif what is CanvasItem:
		at = what.get_global_transform_with_canvas().origin
	elif what is Node3D:
		at = tree.root.get_camera_3d().unproject_position(what.global_position)
	else:
		await fail("a tap or a drag needs a place or a node that is there, not %s" % what)
	return tree.root.get_screen_transform() * at


func _press(at: Vector2, down: bool) -> void:
	var event := InputEventMouseButton.new()
	event.button_index = MOUSE_BUTTON_LEFT
	event.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
	event.pressed = down
	event.position = at
	event.global_position = at
	Input.parse_input_event(event)


## Holds one of the game's own input actions down for so long: `await daichi.hold("jump", 0.2)`.
func hold(action: StringName, seconds := 0.1) -> void:
	_act(action, true)
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		await frames()
	_act(action, false)


## As an event, so the game hears it in `_input` too.
func _act(action: StringName, down: bool) -> void:
	var event := InputEventAction.new()
	event.action = action
	event.pressed = down
	Input.parse_input_event(event)


## Ends the run here: the user reads `why`. Call it with `await`, nothing after it runs.
func fail(why: String) -> void:
	if _answer:
		_answer.fail(why)
		_answer = null
	await _never


## The run is through. What it gives is shown to the user.
func done(said: Variant) -> void:
	if _answer:
		_answer.ok(JSON.stringify(null if said == null else str(said)))
		_answer = null


## Another run takes its place: it stops at the next frame it waits for.
func leave() -> void:
	done(null)
