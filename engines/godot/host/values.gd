extends RefCounted
## The values of a node for the Inspector: what they are now, whether the game's files say them, and
## how a scene file writes them.

const Things := preload("things.gd")

## Shown also when nobody has set them.
const ALWAYS: Array[StringName] = [&"position", &"rotation", &"scale", &"size", &"visible", &"modulate", &"text", &"zoom", &"fov", &"light_color", &"light_energy", &"energy", &"color", &"flip_h", &"wait_time", &"volume_db", &"amount", &"lifetime", &"speed_scale", &"mass", &"gravity_scale", &"z_index"]
## Shown first.
const PLACE: Array[StringName] = [&"position", &"size", &"rotation", &"scale"]
## Never shown: Godot sets them for itself, or they say the same as others.
const NEVER: Array[StringName] = [&"script", &"anchors_preset", &"layout_mode", &"owner", &"multiplayer", &"scene_file_path", &"global_position", &"global_rotation", &"global_transform", &"transform", &"global_basis", &"basis", &"quaternion", &"rotation_edit_mode", &"rotation_order", &"editor_description", &"unique_name_in_owner", &"offset_left", &"offset_top", &"offset_right", &"offset_bottom", &"physics_material_override"]
## A Control's place and size are kept as distances from its anchors.
const EDGES: Array[StringName] = [&"offset_left", &"offset_top", &"offset_right", &"offset_bottom"]

const ON := PROPERTY_USAGE_SCRIPT_VARIABLE

## What the scripts of a scene shown alone said of their nodes: `{ script, values }` by id (`alone.gd`).
static var scripted := {}


func fields(node: Node) -> Variant:
	if node == null:
		return null
	var place := []
	var own_values := []
	var others := []
	var filed := _filed(node)
	var script := script_of(node)
	var group := node.get_class()
	for about in _properties(node):
		if about.usage & PROPERTY_USAGE_CATEGORY:
			group = about.name
			continue
		var name: StringName = about.name
		var own: int = about.usage & ON
		if name in NEVER or name.begins_with("_") or name.begins_with("metadata/") or not (about.usage & PROPERTY_USAGE_EDITOR or own):
			continue
		var value: Variant = value_of(node, name)
		if not own and not name in ALWAYS and not filed.said.has(name) and _same(value, _usual(node, name)):
			continue
		var fixed := _why_fixed(node, about, value, filed)
		if name in PLACE:
			_field(place, about, value, "Place", fixed)
		elif own:
			_field(own_values, about, value, _words(script.resource_path.get_file().get_basename()), fixed)
		else:
			_field(others, about, value, group, fixed)
	for path: String in [script.resource_path if script else "", node.scene_file_path]:
		if path:
			others.append({ key = "scene" if path.ends_with("scn") else "script", label = "Scene" if path.ends_with("scn") else "Script", value = path.trim_prefix("res://"), group = "Made of", fixed = "It is made of this file" })
	return place + own_values + others


## The properties of a node, also of a script it had before it was shown alone.
func _properties(node: Node) -> Array[Dictionary]:
	var all := node.get_property_list()
	if scripted.has(node.get_instance_id()) and script_of(node):
		all.append_array(script_of(node).get_script_property_list().filter(func(p: Dictionary) -> bool: return not p.usage & PROPERTY_USAGE_CATEGORY))
	return all


static func script_of(node: Node) -> Script:
	if scripted.has(node.get_instance_id()):
		return scripted[node.get_instance_id()].script
	return node.get_script()


static func value_of(node: Node, name: StringName) -> Variant:
	var id := node.get_instance_id()
	if scripted.has(id) and scripted[id].values.has(name):
		return scripted[id].values[name]
	return node.get(name)


func _same(a: Variant, b: Variant) -> bool:
	if typeof(a) != typeof(b):
		return (a is int or a is float) and (b is int or b is float) and is_equal_approx(a, b)
	match typeof(a):
		TYPE_FLOAT, TYPE_VECTOR2, TYPE_VECTOR3, TYPE_COLOR, TYPE_TRANSFORM3D:
			return is_equal_approx(a, b) if a is float else a.is_equal_approx(b)
	return a == b


# --- what the files say ------------------------------------------------------------------------------

## What the scene files say of a node: `said` by name, `why` nothing can be written there.
func _filed(node: Node) -> Dictionary:
	var place := Things.source(node).split("#")
	if place.size() < 2:
		return { said = {}, why = "The game's code made it" }
	if not place[0].ends_with(".tscn"):
		return { said = {}, why = "It is part of %s" % place[0] }
	var scene := load("res://" + place[0]) as PackedScene
	var said: Variant = _said(scene.get_state(), place[1], true) if scene else null
	if said == null:
		return { said = {}, why = "%s has it from another scene: change it there" % place[0] }
	return { said = said, why = "" }


## What a scene says of the node at `path`, on top of what the scene it is made from says. Nothing
## when it doesn't name the node; `own` when what it has from another scene doesn't count.
func _said(state: SceneState, path: String, own := false) -> Variant:
	for i in state.get_node_count():
		if str(state.get_node_path(i)).trim_prefix("./") != path:
			continue
		var from := state.get_node_instance(i)
		var out: Dictionary = _said(from.get_state(), ".") if from else {}
		for j in state.get_node_property_count(i):
			out[state.get_node_property_name(i, j)] = state.get_node_property_value(i, j)
		return out
	var base := state.get_node_instance(0) if state.get_node_count() and not own else null
	return _said(base.get_state(), path) if base else null


## What a value is when no file says it. A script's own first values only one of its nodes can tell.
func _usual(node: Node, name: StringName) -> Variant:
	var script := script_of(node)
	for about in script.get_script_property_list() if script else []:
		if about.name == name:
			return _first_values(script).get(name)
	return ClassDB.class_get_property_default_value(node.get_class(), name)


static var _first := {}

static func _first_values(script: Script) -> Dictionary:
	if _first.has(script):
		return _first[script]
	var out := {}
	_first[script] = out
	# Making one runs its _init: only of a script that has none.
	if script.get_script_method_list().any(func(m: Dictionary) -> bool: return m.name == "_init") or not script.can_instantiate():
		return out
	var one: Object = script.new()
	for about in script.get_script_property_list():
		if about.usage & PROPERTY_USAGE_STORAGE:
			out[about.name] = one.get(about.name)
	if one is Node:
		one.free()
	return out


## A Control's place and size are its four edges: those a change along `x` or `y` moves, or all. Godot
## counts all four anew when either changes, also from a size its words made larger than the file says.
static func edges(axis := "") -> Array[StringName]:
	var out: Array[StringName] = []
	for i in 4:
		if axis != ("y" if i % 2 == 0 else "x"):
			out.append(EDGES[i])
	return out


## The names a scene file keeps this value under.
func _kept(node: Node, about: Dictionary, key := "") -> Array[StringName]:
	if node is Node3D and about.name in [&"position", &"rotation", &"scale"]:
		return [&"transform"]
	if node is Control and about.name in [&"position", &"size"]:
		return edges(key.right(1))
	var itself: Array[StringName] = []
	if about.usage & PROPERTY_USAGE_STORAGE:
		itself.append(about.name)
	return itself


## Why the user can't change this value; "" when it is what the files say, so it can be written there.
func _why_fixed(node: Node, about: Dictionary, value: Variant, filed: Dictionary) -> String:
	if filed.why:
		return filed.why
	if value is Object or value is Array or value is Dictionary or value is NodePath:
		return "Change it in the scene file"
	if node is Control and about.name in [&"position", &"size"] and node.get_parent() is Container:
		return "%s places it" % node.get_parent().name
	var kept := _kept(node, about)
	if kept.is_empty():
		return "The game's code sets it while it runs"
	for name in kept:
		var says: Variant = filed.said[name] if filed.said.has(name) else _usual(node, name)
		if not _same(value_of(node, name), says):
			return "The game's code changes it"
	return ""


# --- as the Inspector shows them -------------------------------------------------------------------

func _field(out: Array, about: Dictionary, value: Variant, group: String, fixed: String) -> void:
	var name: String = about.name
	var one := { key = name, label = _words(name), value = value, group = group }
	if fixed:
		one.fixed = fixed
	var turned: bool = "radians" in about.hint_string
	match typeof(value):
		TYPE_BOOL:
			pass
		TYPE_INT, TYPE_FLOAT:
			if value is float and not is_finite(value):
				one.value = str(value)
			elif about.hint == PROPERTY_HINT_ENUM and value is int:
				var choices := _choices(about.hint_string)
				one.options = choices.keys()
				one.value = str(choices.find_key(value))
			elif turned:
				one.merge({ value = snappedf(rad_to_deg(value), 0.01), unit = "°" }, true)
			if about.hint == PROPERTY_HINT_RANGE and not turned:
				_range(one, about.hint_string)
			if name == "rotation":
				one.merge({ row = "Rotation", label = "Angle" }, true)
		TYPE_STRING, TYPE_STRING_NAME, TYPE_NODE_PATH:
			one.value = str(value)
		TYPE_COLOR:
			one.merge({ value = "#" + value.to_html(value.a < 1.0), kind = "color" }, true)
		TYPE_VECTOR2, TYPE_VECTOR2I, TYPE_VECTOR3, TYPE_VECTOR3I:
			for i in 3 if value is Vector3 or value is Vector3i else 2:
				var axis: String = "xyz"[i]
				var part := one.duplicate()
				part.merge({ key = axis if name == "position" else "%s.%s" % [name, axis], label = axis.to_upper(), row = _words(name) }, true)
				part.value = snappedf(rad_to_deg(value[i]), 0.01) if turned else plain(value[i])
				if turned:
					part.unit = "°"
				out.append(part)
			return
		TYPE_OBJECT:
			if not value is Resource:
				return
			one.value = value.resource_path.trim_prefix("res://") if value.resource_path else value.get_class()
		TYPE_ARRAY, TYPE_DICTIONARY:
			one.value = str(value).left(200)
		_:
			return
	out.append(one)


## A vector's parts have fewer digits than a number, and a scale worked out of a matrix is a bit off:
## 0.85999995 is 0.86.
static func plain(value: float) -> float:
	return snappedf(value, 0.00001)


## `screen_size` is "Screen size", `theme_override_fonts/font` is "Font".
func _words(name: String) -> String:
	var words := name.get_slice("/", name.get_slice_count("/") - 1).replace("_", " ").strip_edges()
	return words.left(1).to_upper() + words.substr(1)


## `Ignore,Pass:2` by name.
func _choices(hint: String) -> Dictionary:
	var out := {}
	var next := 0
	for choice in hint.split(","):
		if ":" in choice:
			next = int(choice.get_slice(":", 1))
		out[choice.get_slice(":", 0)] = next
		next += 1
	return out


## `0,1,0.05,or_greater`: from, to, step.
func _range(one: Dictionary, hint: String) -> void:
	var parts := hint.split(",")
	if parts.size() > 2 and parts[2].is_valid_float():
		one.step = float(parts[2])
	if parts[0].is_valid_float() and not "or_less" in hint:
		one.min = float(parts[0])
	if parts.size() > 1 and parts[1].is_valid_float() and not "or_greater" in hint:
		one.max = float(parts[1])


# --- changing one ----------------------------------------------------------------------------------

func _about(node: Node, key: String) -> Dictionary:
	var name := "position" if key in ["x", "y", "z"] else key.get_slice(".", 0)
	for about in _properties(node):
		if about.name == name and not about.usage & (PROPERTY_USAGE_CATEGORY | PROPERTY_USAGE_GROUP | PROPERTY_USAGE_SUBGROUP):
			return about
	return {}


## Sets a value as the Inspector says it.
func put(node: Node, key: String, value: Variant) -> void:
	var about := _about(node, key) if node else {}
	if about.is_empty():
		return
	var name: StringName = about.name
	var old: Variant = value_of(node, name)
	var turned: bool = "radians" in about.hint_string
	var new: Variant = value
	match typeof(old):
		TYPE_INT:
			new = _choices(about.hint_string).get(value, old) if value is String else int(value)
		TYPE_FLOAT:
			new = deg_to_rad(value) if turned else float(value)
		TYPE_COLOR:
			new = Color.html(value) if value is String else Color.hex((int(value) << 8) | 0xff)
		TYPE_VECTOR2, TYPE_VECTOR2I, TYPE_VECTOR3, TYPE_VECTOR3I:
			new = old
			for i in 3 if old is Vector3 or old is Vector3i else 2:
				new[i] = old[i] if turned else plain(old[i])
			new["xyz".find(key.right(1))] = deg_to_rad(value) if turned else value
		TYPE_STRING_NAME:
			new = StringName(value)
	var id := node.get_instance_id()
	if scripted.has(id) and scripted[id].values.has(name):
		scripted[id].values[name] = new
	else:
		var others := {}
		if node is Control and name in [&"position", &"size"]:
			for edge in edges("x" if key.ends_with("y") else "y"):
				others[edge] = node.get(edge)
		node.set(name, new)
		for edge: StringName in others:
			node.set(edge, others[edge])
	var place := Things.source(node).split("#")
	if place.size() == 2:
		for kept in _kept(node, about, key):
			_keep(place, kept, value_of(node, kept))


## The scenes with changed values. Without a hold on them Godot would read the old file again.
static var _changed := {}

## Puts a value into the scene as Godot has it in memory, for the nodes it makes from now on.
func _keep(place: PackedStringArray, name: StringName, value: Variant) -> void:
	var scene := load("res://" + place[0]) as PackedScene
	_changed[place[0]] = scene
	var state := scene.get_state()
	var raw: Dictionary = scene._bundled
	var names: PackedStringArray = raw.names
	names.append(name)
	var values: Array = raw.variants
	values.append(value)
	# Each node is its parent, owner, type, name, scene, how many values, those, how many groups, those.
	var nodes: PackedInt32Array = raw.nodes
	var at := 0
	for i in state.get_node_count():
		var count := nodes[at + 5]
		if str(state.get_node_path(i)).trim_prefix("./") == place[1]:
			var has := range(count).filter(func(j: int) -> bool: return names[nodes[at + 6 + j * 2]] == name)
			if has:
				nodes[at + 7 + has[0] * 2] = values.size() - 1
			else:
				nodes[at + 5] += 1
				nodes.insert(at + 6, values.size() - 1)
				nodes.insert(at + 6, names.size() - 1)
			break
		at += 6 + count * 2
		at += 1 + nodes[at]
	raw.merge({ names = names, variants = values, nodes = nodes }, true)
	scene._bundled = raw


## How a scene file writes the values under these keys, once the node has them, for `write.mjs`:
## `values` is `[name, text]`, the text null for one that needn't be said; `order` is Godot's own.
func written(node: Node, keys: Array) -> Variant:
	var place := Things.source(node).split("#") if node else PackedStringArray()
	if place.size() < 2:
		return null
	var values := []
	var seen := []
	for key: String in keys:
		for name in _kept(node, _about(node, key), key):
			if name in seen:
				continue
			seen.append(name)
			var value: Variant = value_of(node, name)
			values.append([name, null if _same(value, _under(node, place, name)) else var_to_str(value)])
	var order := []
	for about in _properties(node):
		if about.usage & PROPERTY_USAGE_STORAGE and not about.name in order:
			order.append(about.name)
	return { values = values, order = order }


## What the value is when the node's own scene file says nothing of it.
func _under(node: Node, place: PackedStringArray, name: StringName) -> Variant:
	var state := (load("res://" + place[0]) as PackedScene).get_state()
	for i in state.get_node_count():
		if str(state.get_node_path(i)).trim_prefix("./") == place[1] and state.get_node_instance(i):
			var below: Dictionary = _said(state.get_node_instance(i).get_state(), ".")
			if below.has(name):
				return below[name]
	return _usual(node, name)
