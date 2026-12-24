extends RefCounted
## The handles on one node: where they are in the picture, and what dragging one does to the node. The
## page draws them (`editor/index.ts`). Points are in the canvas's own pixels.

const Things := preload("things.gd")
const Values := preload("values.gd")

const ALL: Array[StringName] = [&"position", &"rotation", &"scale", &"size"]
const TURN := 15.0
const PART := 0.05
## The grid's step in 3D, in metres: Daichi's own counts pixels.
const METRES := 0.25
const AXES: Array[Vector3] = [Vector3.RIGHT, Vector3.UP, Vector3.BACK]
const ROUND := 32

## The node that is dragged, its values when that began, and by what it is held.
var _node: Node
var _start := {}
## A Control's four edges then.
var _edges := {}
var _tool := ""
var _axis := ""
var _from := Vector2.ZERO
var _is_local := false
## In 2D: from the node's parent to the canvas. In 3D: the camera.
var _over := Transform2D.IDENTITY
var _self := Transform2D.IDENTITY
var _placed := Transform3D.IDENTITY


## `at` its own place, `arms` where each axis's arm ends, `rings` to turn it, `box` around it.
func shape(node: Node, is_local: bool, long: float) -> Variant:
	if not (node is Node2D or node is Control or node is Node3D) or not node.is_visible_in_tree():
		return null
	var out := { site = Things.source(node), name = str(node.name), arms = [], rings = [], box = [] }
	if node is Node3D:
		var camera := node.get_viewport().get_camera_3d()
		if camera == null or node == camera or camera.is_position_behind(node.global_position):
			return null
		out.at = _seen(node, node.global_position)
		var far := long * _a_pixel(node, camera)
		for axis in _axes(node, is_local):
			out.arms.append(_seen(node, node.global_position + axis * far))
			var ring := []
			var side := axis.cross(Vector3.UP if absf(axis.y) < 0.9 else Vector3.RIGHT).normalized()
			for i in ROUND + 1:
				ring.append(_seen(node, node.global_position + side.rotated(axis, TAU * i / ROUND) * far))
			out.rings.append(ring)
		return out
	var here := Things.on_canvas(node)
	var over := here * (node.get_transform() as Transform2D).affine_inverse()
	var at := here * _pivot(node)
	out.at = _pair(at)
	var turned: float = node.rotation if is_local else 0.0
	for axis: Vector2 in [Vector2.RIGHT, Vector2.DOWN]:
		out.arms.append(_pair(at + over.basis_xform(axis.rotated(turned)).normalized() * long))
	var box := Things.box_of(node)
	if box.has_area():
		for corner: Vector2 in [box.position, Vector2(box.end.x, box.position.y), box.end, Vector2(box.position.x, box.end.y)]:
			out.box.append(_pair(here * corner))
	return out


static func _pair(point: Vector2) -> Array:
	return [point.x, point.y]


static func _pivot(node: Node) -> Vector2:
	return node.get_combined_pivot_offset() if node.has_method(&"get_combined_pivot_offset") else node.pivot_offset if node is Control else Vector2.ZERO


static func _seen(node: Node3D, point: Vector3) -> Array:
	return _pair(node.get_viewport().get_screen_transform() * node.get_viewport().get_camera_3d().unproject_position(point))


## So many metres are one of the picture's pixels, where the node is.
static func _a_pixel(node: Node3D, camera: Camera3D) -> float:
	var one := node.global_position + camera.global_basis.x
	var there := node.get_viewport().get_screen_transform() * (camera.unproject_position(one) - camera.unproject_position(node.global_position))
	return 1.0 / maxf(there.length(), 0.0001)


static func _axes(node: Node3D, is_local: bool) -> Array[Vector3]:
	var out: Array[Vector3] = []
	for axis in AXES:
		out.append((node.global_basis * axis).normalized() if is_local else axis)
	return out


## The user holds a handle of `tool`: the axis `x`, `y` or `z`, "" for all, or `-1,1` an edge or corner.
func grab(node: Node, tool: String, axis: String, is_local: bool, from: Vector2) -> void:
	_node = node
	_tool = tool
	_axis = axis
	_is_local = is_local
	_from = from
	_start = {}
	for name in ALL:
		if name in node:
			_start[name] = node.get(name)
	_edges = {}
	if node is Control:
		for edge in Values.EDGES:
			_edges[edge] = node.get(edge)
	if node is Node3D:
		_placed = node.global_transform
	else:
		_self = Things.on_canvas(node)
		_over = _self * (node.get_transform() as Transform2D).affine_inverse()


## The handle is here now. `snap` is the grid's step: 0 for none.
func drag(to: Vector2, snap: float) -> void:
	if not is_instance_valid(_node):
		return
	if _node is Node3D:
		_drag_3d(to, snap)
		return
	var back := _over.affine_inverse()
	var pivot := _over.affine_inverse() * (_self * _pivot(_node))
	match _tool:
		"move":
			var by := back * to - back * _from
			if _axis:
				var axis := (Vector2.RIGHT if _axis == "x" else Vector2.DOWN).rotated(_start.rotation if _is_local else 0.0)
				by = axis * by.dot(axis)
			_node.position = _moved(by, snap)
		"rotate":
			var angle := rad_to_deg(_start.rotation + (back * _from - pivot).angle_to(back * to - pivot))
			_node.rotation = deg_to_rad(snappedf(angle, TURN if snap else 0.1))
		"scale":
			_node.scale = _scaled(to, Vector2(_self.affine_inverse() * to), Vector2(_self.affine_inverse() * _from), _pivot(_node), snap)
		"rect":
			_resize(to, snap)


## Its new place: on the grid in the directions it moves, and where it was in the others.
func _moved(by: Variant, snap: float) -> Variant:
	var fine := 0.001 if by is Vector3 else 0.01
	var out: Variant = _start.position
	var turned: bool = _axis != "" and _is_local and _start.rotation != _start.rotation * 0.0
	if turned and snap:
		by = by.normalized() * snappedf(by.length(), snap)
	for i in 3 if by is Vector3 else 2:
		if absf(by[i]) > fine / 10.0:
			out[i] = snappedf(out[i] + by[i], snap if snap and not turned else fine)
	return out


## How many times longer the arm is than it was. The middle handle pulls away from the lower left.
func _scaled(to: Vector2, now: Variant, was: Variant, pivot: Variant, snap: float) -> Variant:
	var part := PART if snap else 0.01
	var out: Variant = _start.scale
	if _axis.is_empty():
		var pull := to - _from
		return (out * (1.0 + (pull.x - pull.y) / 150.0)).snapped((Vector3.ONE if out is Vector3 else Vector2.ONE) * part)
	var i := "xyz".find(_axis)
	if not is_zero_approx(was[i] - pivot[i]):
		out[i] = snappedf(out[i] * (now[i] - pivot[i]) / (was[i] - pivot[i]), part)
	return out


## Drags an edge or a corner; the one across stays where it is.
func _resize(to: Vector2, snap: float) -> void:
	var side := Vector2(float(_axis.get_slice(",", 0)), float(_axis.get_slice(",", 1)))
	var box: Rect2 = Rect2(Vector2.ZERO, _start.size) if _node is Control else Things.box_of(_node)
	var here := _over.affine_inverse() * _self
	if snap:
		to = _over * (_over.affine_inverse() * to).snapped(Vector2.ONE * snap)
	var point := _self.affine_inverse() * to
	var still := box.get_center() - side * box.size / 2.0
	var now := box.size
	for i in 2:
		if side[i]:
			now[i] = maxf((point[i] - still[i]) * side[i], 1.0)
	if _node is Control:
		_node.size = now.round()
	else:
		for i in 2:
			if side[i]:
				_node.scale[i] = snappedf(_start.scale[i] * now[i] / box.size[i], 0.001)
	_node.position = _start.position
	var changed: Rect2 = Rect2(Vector2.ZERO, _node.size) if _node is Control else box
	var stays: Vector2 = (_node.get_transform() as Transform2D) * (changed.get_center() - side * changed.size / 2.0)
	_node.position = (_start.position + here * still - stays).snapped(Vector2.ONE * 0.01)


func _drag_3d(to: Vector2, snap: float) -> void:
	var node: Node3D = _node
	var i := "xyz".find(_axis) if _axis else -1
	var at := _placed.origin
	var kept := node.global_transform
	node.global_transform = _placed
	var axis := _axes(node, _is_local or _tool == "scale")[i] if i >= 0 else Vector3.ZERO
	node.global_transform = kept
	var parent := node.get_parent_node_3d()
	var back := parent.global_basis.inverse() if parent and not node.top_level else Basis.IDENTITY
	match _tool:
		"move":
			var by := axis * (_along(axis, at, to) - _along(axis, at, _from))
			if i < 0:
				var facing := node.get_viewport().get_camera_3d().global_basis.z
				var now: Variant = _on_plane(facing, at, to)
				var was: Variant = _on_plane(facing, at, _from)
				if now == null or was == null:
					return
				by = now - was
			node.position = _moved(back * by, METRES if snap else 0.0)
		"rotate":
			if i < 0:
				return
			var now: Variant = _on_plane(axis, at, to)
			var was: Variant = _on_plane(axis, at, _from)
			if now == null or was == null:
				return
			var angle: float = (was - at).signed_angle_to(now - at, axis)
			angle = deg_to_rad(snappedf(rad_to_deg(angle), TURN if snap else 0.1))
			var turned := Basis((back * axis).normalized(), angle) * Basis.from_euler(_start.rotation)
			node.rotation = turned.get_euler()
			node.scale = _start.scale
		"scale", "rect":
			var now := Vector3.ZERO
			var was := Vector3.ZERO
			if i >= 0:
				now[i] = _along(axis, at, to)
				was[i] = _along(axis, at, _from)
			node.scale = _scaled(to, now, was, Vector3.ZERO, snap)


func _ray(point: Vector2) -> Array[Vector3]:
	var viewport := _node.get_viewport()
	var at := viewport.get_screen_transform().affine_inverse() * point
	var camera := viewport.get_camera_3d()
	return [camera.project_ray_origin(at), camera.project_ray_normal(at)]


## How far along the axis is the place nearest to what is seen at `point`.
func _along(axis: Vector3, at: Vector3, point: Vector2) -> float:
	var ray := _ray(point)
	var slant := axis.dot(ray[1])
	var between := at - ray[0]
	var wide := 1.0 - slant * slant
	return 0.0 if wide < 0.0001 else (slant * ray[1].dot(between) - axis.dot(between)) / wide


func _on_plane(normal: Vector3, at: Vector3, point: Vector2) -> Variant:
	var ray := _ray(point)
	return Plane(normal, at).intersects_ray(ray[0], ray[1])


## What the drag changed, as the Inspector names it: `[key, before, after]`.
func drop() -> Array:
	var out := []
	if not is_instance_valid(_node):
		return out
	for name: StringName in _start:
		var was: Variant = _start[name]
		var now: Variant = _node.get(name)
		var turned := name == &"rotation"
		if was is float:
			if not is_equal_approx(was, now):
				out.append([name, _said(was, turned), _said(now, turned)])
			continue
		for i in 3 if was is Vector3 else 2:
			if is_equal_approx(was[i], now[i]):
				continue
			var key: String = "xyz"[i] if name == &"position" else "%s.%s" % [name, "xyz"[i]]
			out.append([key, _said(was[i], turned), _said(now[i], turned)])
	for axis in ["x", "y"] if _node is Control else []:
		if not out.any(func(change: Array) -> bool: return change[0] in [axis, "size." + axis]):
			for edge in Values.edges(axis):
				_node.set(edge, _edges[edge])
	_node = null
	return out


func _said(value: float, turned: bool) -> float:
	return snappedf(rad_to_deg(value), 0.01) if turned else Values.plain(value)
