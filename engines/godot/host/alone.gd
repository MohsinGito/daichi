extends Control
## Shows one scene file as Godot's own editor does: nothing in it runs. This node stands where the
## game's screen would be, and the scene is inside it.

const Things := preload("things.gd")
const Values := preload("values.gd")

const DARK := Color("1b1d24")
const LINE := Color(1, 1, 1, 0.06)
## Of the picture: so much is left free around the scene.
const FREE := 0.06
const NEAREST := 8.0
const GRID := 64.0
## The floor's lines, in metres.
const FLOOR := 20

## How the plane of a 2D scene lies in the picture.
var _view := Transform2D.IDENTITY
## Whether the user has moved it: until then it is fitted again.
var _is_moved := false
## A 3D scene is seen from around this point.
var _eye: Camera3D
var _middle := Vector3.ZERO
var _far := 5.0
var _turn := Vector2(0.55, -0.45)
var _floor: MeshInstance3D


func _ready() -> void:
	RenderingServer.set_default_clear_color(DARK)
	for other in get_tree().root.get_children():
		# The game's own autoloads were needed to read its scripts.
		if other != self and not other.has_meta(Things.OURS):
			get_tree().root.remove_child.call_deferred(other)
	var window := get_window()
	size = Vector2(ProjectSettings.get_setting("display/window/size/viewport_width"), ProjectSettings.get_setting("display/window/size/viewport_height"))
	# The game's screen has its own size, whatever the picture's is: a Control in a layer asks for it.
	window.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
	window.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_IGNORE
	window.content_scale_size = Vector2i(size)
	window.content_scale_factor = 1.0
	window.size_changed.connect(_resized)
	var path := _path_of(str(JavaScriptBridge.eval("new URLSearchParams(location.search).get('scene')", true)))
	var scene := load(path) as PackedScene if path else null
	if scene == null:
		push_error("%s can't be opened" % path if path else "There is no such scene")
		return
	var root := scene.instantiate()
	_quiet(root)
	add_child(root)
	_look_around(root)
	# Boxes that lay out what is in them do it after this frame.
	for i in 2:
		await get_tree().process_frame
		fit()


## `res://levels/first.tscn` for `levels.first`.
func _path_of(id: String, folder := "res://") -> String:
	for file in DirAccess.get_files_at(folder):
		var path := folder.path_join(file)
		if file.ends_with(".tscn") and path.trim_prefix("res://").trim_suffix(".tscn").replace("/", ".") == id:
			return path
	for inside in DirAccess.get_directories_at(folder):
		if inside.begins_with("."):
			continue
		var found := _path_of(id, folder.path_join(inside))
		if found:
			return found
	return ""


## Takes the scripts off, and whatever else would start something. The values stay known (`Values.scripted`).
func _quiet(root: Node) -> void:
	var all: Array[Node] = [root]
	all.append_array(root.find_children("*", "", true, false))
	for node in all:
		for heard in node.get_incoming_connections():
			if heard.flags & CONNECT_PERSIST:
				heard.signal.disconnect(heard.callable)
	for node in all:
		var script := node.get_script() as Script
		var values := {}
		if script:
			for about in script.get_script_property_list():
				if about.usage & PROPERTY_USAGE_STORAGE:
					values[about.name] = node.get(about.name)
			node.set_script(null)
		var still := { process_mode = PROCESS_MODE_INHERIT }
		if &"autoplay" in node:
			still.autoplay = false if node.get(&"autoplay") is bool else ""
		if node is CanvasLayer:
			still.follow_viewport_enabled = true
		elif node is Camera2D:
			still.enabled = false
		elif node is Camera3D:
			still.current = false
		for name: String in still:
			if node.get(name) != still[name]:
				values[StringName(name)] = node.get(name)
				node.set(name, still[name])
		if script or values:
			Values.scripted[node.get_instance_id()] = { script = script, values = values }
	process_mode = PROCESS_MODE_DISABLED


## A camera of our own, and light where the scene has none, when something in it is 3D.
func _look_around(root: Node) -> void:
	var is_deep := root is Node3D or not root.find_children("*", "Node3D", true, false).is_empty()
	if not is_deep:
		return
	# A camera says where a point is seen only while the picture isn't pulled wide or tall.
	get_window().content_scale_aspect = Window.CONTENT_SCALE_ASPECT_EXPAND
	_eye = _ours(Camera3D.new())
	_eye.make_current()
	var lights := root.find_children("*", "Light3D", true, false)
	if root.find_children("*", "WorldEnvironment", true, false).is_empty():
		var around := Environment.new()
		around.background_mode = Environment.BG_COLOR
		around.background_color = DARK
		around.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
		around.ambient_light_color = Color.WHITE
		around.ambient_light_energy = 0.3 if lights else 0.6
		_eye.environment = around
	if lights.is_empty():
		var sun: DirectionalLight3D = _ours(DirectionalLight3D.new())
		sun.rotation = Vector3(-0.9, 0.6, 0)


func _ours(node: Node) -> Node:
	node.set_meta(Things.OURS, true)
	add_child(node)
	return node


# --- what is seen ------------------------------------------------------------------------------------

## All of the scene, with the game's screen around it when something in it is laid out on that.
func fit() -> void:
	if _is_moved:
		return
	if _eye:
		_look_at_box(_box(self))
		return
	var all := Rect2()
	var is_laid_out := false
	for node: Node in find_children("*", "CanvasItem", true, false):
		if not node.is_visible_in_tree():
			continue
		is_laid_out = is_laid_out or node is Control
		var box := Things.box_of(node)
		if box.has_area():
			var rect: Rect2 = _on_plane(node) * box
			all = all.merge(rect) if all.has_area() else rect
	var whole := Rect2(Vector2.ZERO, size)
	_has_screen = is_laid_out or not all.has_area() or all.size.x > size.x / 2.0 or all.size.y > size.y / 2.0
	_show(whole.merge(all) if is_laid_out and all.has_area() else all if all.has_area() else whole)


## Where a 2D node is on the scene's plane.
func _on_plane(item: CanvasItem) -> Transform2D:
	return _view.affine_inverse() * Things.on_canvas(item)


func _show(rect: Rect2) -> void:
	var picture := Vector2(get_window().size)
	var zoom := minf(NEAREST, minf(picture.x / rect.size.x, picture.y / rect.size.y) * (1.0 - 2.0 * FREE))
	_see(Transform2D(0.0, Vector2.ONE * zoom, 0.0, picture / 2.0 - rect.get_center() * zoom))


func _see(view: Transform2D) -> void:
	_view = view
	var viewport := get_viewport()
	viewport.canvas_transform = viewport.get_screen_transform().affine_inverse() * view
	queue_redraw()


func _resized() -> void:
	_see(_view)
	fit()


static func _box(root: Node) -> AABB:
	var all := AABB()
	var parts := root.find_children("*", "VisualInstance3D", true, false)
	if root is VisualInstance3D:
		parts.append(root)
	for part: VisualInstance3D in parts:
		if part is Light3D or not part.is_visible_in_tree() or not part.get_aabb().has_surface() or part.has_meta(Things.OURS):
			continue
		var box := part.global_transform * part.get_aabb()
		all = all.merge(box) if all.has_surface() else box
	return all


func _look_at_box(box: AABB) -> void:
	if box.has_surface():
		_middle = box.get_center()
		_far = maxf(box.size.length() / 2.0 / sin(deg_to_rad(_eye.fov / 2.0)), 0.1)
	_place_eye()


func _place_eye() -> void:
	var back := Basis.from_euler(Vector3(_turn.y, _turn.x, 0.0))
	_eye.global_transform = Transform3D(back, _middle + back.z * _far)
	_eye.near = maxf(_far / 500.0, 0.001)
	_eye.far = maxf(_far * 100.0, 1000.0)


## Brings a node into view.
func focus(node: Node) -> void:
	_is_moved = true
	if node is Node3D:
		var box := _box(node)
		_look_at_box(box if box.has_surface() else AABB(node.global_position - Vector3.ONE / 2.0, Vector3.ONE))
	elif node is CanvasItem:
		var rect: Rect2 = _on_plane(node) * Things.box_of(node)
		_show(rect.grow(maxf(rect.size.length(), 32.0) / 2.0))


## The user moves the picture: `pan`, `turn` in its pixels, `zoom` around the point `at`.
func move(by: Dictionary) -> void:
	_is_moved = true
	var pan := Vector2(by.pan[0], by.pan[1]) if by.has("pan") else Vector2.ZERO
	var zoom: float = by.get("zoom", 1.0)
	if _eye == null:
		var at := Vector2(by.at[0], by.at[1]) if by.has("at") else Vector2.ZERO
		_see(Transform2D(0.0, Vector2.ONE * zoom, 0.0, at - at * zoom + pan) * _view)
		return
	if by.has("turn"):
		_turn -= Vector2(by.turn[0], by.turn[1]) * 0.008
		_turn.y = clampf(_turn.y, -PI / 2, PI / 2)
	_far = maxf(_far / zoom, 0.01)
	var a_pixel := 2.0 * _far * tan(deg_to_rad(_eye.fov / 2.0)) / get_window().size.y
	_middle -= (_eye.basis.x * pan.x - _eye.basis.y * pan.y) * a_pixel
	_place_eye()


## Around something small, as a coin, the game's screen says nothing.
var _has_screen := false

## Where the game's screen is in the picture.
func screen() -> Variant:
	if not _has_screen:
		return null
	var rect := _view * Rect2(Vector2.ZERO, size)
	return [rect.position.x, rect.position.y, rect.size.x, rect.size.y]


var _has_grid := false

func grid(on: bool) -> void:
	_has_grid = on
	queue_redraw()
	if _eye and _floor == null:
		var lines := ImmediateMesh.new()
		var plain := StandardMaterial3D.new()
		plain.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		plain.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		plain.albedo_color = Color(1, 1, 1, 0.15)
		lines.surface_begin(Mesh.PRIMITIVE_LINES, plain)
		for i in range(-FLOOR, FLOOR + 1):
			for point: Vector3 in [Vector3(i, 0, -FLOOR), Vector3(i, 0, FLOOR), Vector3(-FLOOR, 0, i), Vector3(FLOOR, 0, i)]:
				lines.surface_add_vertex(point)
		lines.surface_end()
		_floor = _ours(MeshInstance3D.new())
		_floor.mesh = lines
	if _floor:
		_floor.visible = on


func _draw() -> void:
	if _eye or not _has_grid:
		return
	var seen := _view.affine_inverse() * Rect2(Vector2.ZERO, get_window().size)
	var step := GRID
	while step * _view.x.x < 24.0:
		step *= 4.0
	var x := floorf(seen.position.x / step) * step
	while x < seen.end.x:
		draw_line(Vector2(x, seen.position.y), Vector2(x, seen.end.y), LINE)
		x += step
	var y := floorf(seen.position.y / step) * step
	while y < seen.end.y:
		draw_line(Vector2(seen.position.x, y), Vector2(seen.end.x, y), LINE)
		y += step
