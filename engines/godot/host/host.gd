extends Node
## Godot's side of Daichi's link. The page's side (`link/index.ts`) calls `_called`, and gets each
## answer in the object it hands over. Only the page Daichi opens has this node.

const SCENARIOS := "res://.daichi/scenarios"
const ACTIONS := "res://.daichi/actions"
const Things := preload("things.gd")
const Values := preload("values.gd")
const Kit := preload("kit.gd")
const Alone := preload("alone.gd")
const Handles := preload("handles.gd")

var _things := Things.new()
var _values := Values.new()
var _handles := Handles.new()
## The page shows one scene file, and the game's own nodes start only so that its scripts can be read.
var _is_alone := false
## JavaScript keeps no hold of it: without this it is gone.
var _callback: JavaScriptObject
var _page: JavaScriptObject
var _errors: Object
## The first script that couldn't be read since a run began, and why.
var _unread := ""
## The Scenario that runs, and the Actions beside it.
var _scenario: Kit
var _runs: Array[Kit] = []


func _enter_tree() -> void:
	process_mode = PROCESS_MODE_ALWAYS
	# It evens out the time between frames, and so plays slow motion too fast.
	OS.delta_smoothing = false
	if not OS.has_feature("web"):
		return
	_page = JavaScriptBridge.get_interface("window")
	set_meta(Things.OURS, true)
	_is_alone = str(ProjectSettings.get_setting("application/run/main_scene")).ends_with("/alone.tscn")
	AudioServer.set_bus_mute(0, _is_alone)
	if ClassDB.class_exists(&"Logger"):
		_errors = load("res://.daichi/local/kit/engine/host/errors.gd").new()
		_errors.heard.connect(_heard)
		OS.call(&"add_logger", _errors)
		_page.daichiHears = true


func _ready() -> void:
	if _page == null:
		return
	_callback = JavaScriptBridge.create_callback(_called)
	_page.daichiGodot = _callback
	JavaScriptBridge.eval("window.dispatchEvent(new Event('daichi-godot'))", true)


## `[what, arguments as JSON, { ok(json), fail(text) }]`
func _called(args: Array) -> void:
	var what: String = args[0]
	var given: Array = JSON.parse_string(args[1])
	var answer: JavaScriptObject = args[2]
	match what:
		"scenario":
			_play(SCENARIOS, given[0], given[1], answer)
		"action":
			_play(ACTIONS, given[0], given[1], answer)
		_:
			answer.ok(JSON.stringify(_ask(what, given)))


## What is known at once.
func _ask(what: String, given: Array) -> Variant:
	var tree := get_tree()
	match what:
		"version":
			return Engine.get_version_info().string
		"busy":
			return busy(tree)
		"tree":
			return _things.list(tree.root, self)
		"rects":
			return _things.rects(tree.root, self, given[0])
		"pick":
			return _things.pick(tree.root, self, Vector2(given[0], given[1]))
		"props":
			return _values.fields(_node(given[0]))
		"set":
			_values.put(_node(given[0]), given[1], given[2])
		"write":
			return _values.written(_node(given[0]), given[1])
		"seed":
			seed(int(given[0]))
		"config":
			_config(given[0], given[1])
		"value":
			return _value(given[0])
		"count":
			return tree.get_node_count_in_group(given[0])
		"scene":
			return _scene_id(tree.current_scene)
		"numbers":
			return _numbers()
		"hide":
			return _things.hide(tree.root, self, given[0])
		"shape":
			return _handles.shape(_node(given[0]), given[1], given[2])
		"grab":
			_handles.grab(_node(given[0]), given[1], given[2], given[3], Vector2(given[4], given[5]))
		"drag":
			_handles.drag(Vector2(given[0], given[1]), given[2])
		"drop":
			return _handles.drop()
		"screen":
			return _alone().screen()
		"move":
			_alone().move(given[0])
		"focus":
			_alone().focus(_node(given[0]))
		"grid":
			_alone().grid(given[0])
	return null


## The scene file the page shows, when it isn't the game.
func _alone() -> Alone:
	return get_tree().current_scene as Alone


func _node(id: String) -> Node:
	return instance_from_id(int(id)) as Node


## As Daichi lists the scenes: `levels.first` for `levels/first.tscn`.
func _scene_id(scene: Node) -> String:
	if scene == null:
		return ""
	var file := scene.scene_file_path.trim_prefix("res://")
	return file.get_basename().replace("/", ".") if file else str(scene.name)


## Runs `boss.scenario.gd` for `boss`; its chapter `boss.rage` and its event `boss:rage`, which is
## asked for as an action, are the function `rage` in there.
func _play(folder: String, id: String, inputs: Dictionary, answer: JavaScriptObject) -> void:
	var is_scenario := folder == SCENARIOS
	if ":" in id:
		folder = SCENARIOS
	if is_scenario and _scenario:
		# The one before it is over, wherever it was: whoever waits for it gets an end too.
		_scenario.leave()
	var parts := id.replace(":", ".").split(".")
	var name := parts[0] + (".scenario.gd" if folder == SCENARIOS else ".action.gd")
	var function := parts[1].replace("-", "_") if parts.size() > 1 else "run"
	var path := _find(folder, name)
	_unread = ""
	var script := load(path) as GDScript if path else null
	if script == null or not script.can_instantiate():
		await _a_moment()
		var place := path.trim_prefix("res://")
		answer.fail("%s can't be read. %s" % [place, _unread] if path else "there is no %s in %s" % [name, folder.trim_prefix("res://")])
		return
	var side: Object = script.new()
	if not side.has_method(function):
		answer.fail("%s has no function %s" % [path.trim_prefix("res://"), function])
		return
	var kit := Kit.new(get_tree(), script.resource_path, answer)
	if is_scenario:
		_scenario = kit
	_runs.append(kit)
	# An error in the script ends it as if it were done, and is heard a moment later.
	var said: Variant = await side.call(function, kit, inputs)
	await _a_moment()
	kit.done(said)
	_runs.erase(kit)
	if _scenario == kit:
		_scenario = null


## So long takes Godot to say what went wrong.
func _a_moment() -> void:
	for i in 2:
		await get_tree().process_frame


## Where the file of this name is, in the folder or in one inside it.
func _find(folder: String, name: String) -> String:
	if ResourceLoader.exists(folder.path_join(name)):
		return folder.path_join(name)
	for inside in DirAccess.get_directories_at(folder):
		var found := _find(folder.path_join(inside), name)
		if found:
			return found
	return ""


## An error or a warning of Godot's or of a script, with the lines of code it came through.
func _heard(kind: String, text: String, lines: PackedStringArray) -> void:
	if _is_alone and kind != "error":
		return
	_page.daichiHeard(kind, text, "\n".join(lines))
	if kind != "script":
		return
	var why := "%s (%s)" % [text, lines[0].trim_prefix("res://")]
	if text.begins_with("Parse Error") and _unread.is_empty():
		_unread = why
	for kit: Kit in _runs.duplicate():
		for line in lines:
			if kit.path in line:
				kit.fail(_unread if _unread else why)


## A tween or an animation with an end still plays.
static func busy(tree: SceneTree) -> bool:
	for tween in tree.get_processed_tweens():
		if tween.is_running() and tween.get_loops_left() != -1:
			return true
	for player: AnimationPlayer in tree.root.find_children("*", "AnimationPlayer", true, false):
		if player.is_playing() and player.get_animation(player.current_animation).loop_mode == Animation.LOOP_NONE:
			return true
	return false


## Puts new numbers into the JSON the game has loaded: whoever reads them there has the new ones.
func _config(id: String, values: Dictionary) -> void:
	for path in _tunings("res://"):
		if path.get_file() == id + ".tuning.json":
			var file := load(path) as JSON
			if file and file.data is Dictionary:
				_put(file.data.get_or_add("values", {}), values)


func _put(old: Dictionary, now: Dictionary) -> void:
	for key in old.keys():
		if not now.has(key):
			old.erase(key)
	for key in now:
		if old.get(key) is Dictionary and now[key] is Dictionary:
			_put(old[key], now[key])
		else:
			old[key] = now[key]


func _tunings(dir: String) -> PackedStringArray:
	var found := PackedStringArray()
	for file in DirAccess.get_files_at(dir):
		if file.ends_with(".tuning.json"):
			found.append(dir.path_join(file))
	for inside in DirAccess.get_directories_at(dir):
		found.append_array(_tunings(dir.path_join(inside)))
	return found


## `Level:score`, `Level/Hero:position:x`: a value of the node at that path from the root.
func _value(path: String) -> Variant:
	var at := NodePath(path)
	var node := get_tree().root.get_node_or_null(NodePath(at.get_concatenated_names()))
	if node == null:
		return null
	var value: Variant = node.get_indexed(NodePath(at.get_concatenated_subnames()))
	return value if value is bool or value is int or value is float or value == null else str(value)


func _numbers() -> Dictionary:
	var out := {
		timeScale = Engine.time_scale,
		draws = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
		cameras = [],
	}
	var flat := get_viewport().get_camera_2d()
	if flat:
		out.cameras.append({ name = flat.name, x = flat.global_position.x, y = flat.global_position.y, zoom = flat.zoom.x })
	var deep := get_viewport().get_camera_3d()
	if deep:
		var at := deep.global_position
		out.cameras.append({ name = deep.name, x = at.x, y = at.y, z = at.z, zoom = 1.0 })
	return out
