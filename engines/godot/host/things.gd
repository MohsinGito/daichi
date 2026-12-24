extends RefCounted
## What is in the game now, for Daichi: the list, the outlines, what a click means. Places are in the
## canvas's own pixels.

## So many of the game's nodes are listed at most: Daichi asks several times a second.
const MOST := 2000
## Kinds of Control that draw nothing themselves: a click goes through them.
const UNSEEN: Array[StringName] = [&"Control", &"BoxContainer", &"HBoxContainer", &"VBoxContainer", &"MarginContainer", &"CenterContainer", &"GridContainer", &"AspectRatioContainer", &"FlowContainer", &"HFlowContainer", &"VFlowContainer", &"SubViewportContainer", &"ScrollContainer"]
## Half the size, in the game's own units, of the box around something that has a place and no picture.
const MARK := 12.0
## On a node of ours that stands between the game's: what is inside belongs to its parent.
const OURS := &"daichi"


## Every node of the game, a parent before its children.
func _nodes(root: Node, host: Node) -> Array[Node]:
	var found: Array[Node] = []
	var next: Array[Node] = [root]
	while not next.is_empty() and found.size() < MOST:
		var node: Node = next.pop_back()
		if node != root and node != host and not node.has_meta(OURS):
			found.append(node)
		if node != host:
			var inside := node.get_children()
			inside.reverse()
			next.append_array(inside)
	return found


func list(root: Node, host: Node) -> Array:
	var out := []
	for node in _nodes(root, host):
		var one := { id = str(node.get_instance_id()), name = _name(node), type = node.get_class(), visible = _shown(node) }
		var above := node.get_parent()
		while above != root and (above == host or above.has_meta(OURS)):
			above = above.get_parent()
		if above != root:
			one.parent = str(above.get_instance_id())
		var from := source(node)
		if from:
			one.source = { code = from }
		out.append(one)
	return out


## The scene file a node stands in, and its place there: `hud.tscn#Panel/Score`. Nothing for one that
## code made.
static func source(node: Node) -> String:
	var scene := node.owner if node.owner else node
	if scene.scene_file_path.is_empty():
		return ""
	return "%s#%s" % [scene.scene_file_path.trim_prefix("res://"), scene.get_path_to(node)]


## One made by code without a name (`@RigidBody2D@5`) is called by its scene's file.
func _name(node: Node) -> String:
	if not node.name.begins_with("@"):
		return node.name
	return node.get_class() if node.scene_file_path.is_empty() else node.scene_file_path.get_file().get_basename().to_pascal_case()


func _shown(node: Node) -> bool:
	if node is CanvasItem or node is Node3D:
		return node.is_visible_in_tree()
	return node.visible if node is CanvasLayer or node is Window else true


## Outlines by id: `[x, y, w, h]`. Of `only` these, or of all.
func rects(root: Node, host: Node, only: Variant) -> Dictionary:
	var out := {}
	if only == null:
		for node in _nodes(root, host):
			_outline(node, out)
		return out
	for id: String in only:
		var node := instance_from_id(int(id)) as Node
		if node and node.is_inside_tree():
			_outline(node, out)
	return out


func _outline(node: Node, out: Dictionary) -> void:
	var rect := _whole(node)
	if rect.has_area():
		out[str(node.get_instance_id())] = [rect.position.x, rect.position.y, rect.size.x, rect.size.y]


## Its own picture, or, of a thing that only holds others together (a body, a character), all of theirs.
func _whole(node: Node) -> Rect2:
	if not (node is CanvasItem or node is Node3D) or not node.is_visible_in_tree():
		return Rect2()
	var rect := _drawn(node)
	if rect.has_area() or node is Control:
		return rect
	for inside in node.get_children():
		var part := _whole(inside)
		if part.has_area():
			rect = rect.merge(part) if rect.has_area() else part
	return rect if rect.has_area() else _mark(node)


## Where its own picture is on the canvas.
func _drawn(node: Node) -> Rect2:
	if node is CanvasItem:
		var box := box_of(node)
		return on_canvas(node) * box if box.has_area() else Rect2()
	if node is VisualInstance3D and not node is Light3D:
		return _seen_by_camera(node)
	return Rect2()


## Around the place of something without a picture: a marker, a light, a node whose script draws.
func _mark(node: Node) -> Rect2:
	var at := Vector2.INF
	if node is Node2D:
		at = on_canvas(node).origin
	elif node is Node3D:
		var camera := node.get_viewport().get_camera_3d()
		if camera and not camera.is_position_behind(node.global_position) and node != camera:
			at = node.get_viewport().get_screen_transform() * camera.unproject_position(node.global_position)
	return Rect2(at, Vector2.ZERO).grow(MARK) if at.is_finite() else Rect2()


static func on_canvas(item: CanvasItem) -> Transform2D:
	return item.get_viewport().get_screen_transform() * item.get_global_transform_with_canvas()


## The size of what a 2D node draws, around its own origin.
static func box_of(node: CanvasItem) -> Rect2:
	if node is Control:
		return Rect2(Vector2.ZERO, node.size)
	if node is Sprite2D:
		return node.get_rect() if node.texture else Rect2()
	if node is AnimatedSprite2D:
		var frames: SpriteFrames = node.sprite_frames
		if frames == null or not frames.has_animation(node.animation) or frames.get_frame_count(node.animation) == 0:
			return Rect2()
		var picture := frames.get_frame_texture(node.animation, node.frame)
		if picture == null:
			return Rect2()
		var size := picture.get_size()
		return Rect2(node.offset - (size / 2.0 if node.centered else Vector2.ZERO), size)
	if node is Polygon2D:
		return _around(node.polygon, node.offset, 0.0)
	if node is Line2D:
		return _around(node.points, Vector2.ZERO, node.width / 2.0)
	if node is Path2D and node.curve:
		return _around(node.curve.get_baked_points(), Vector2.ZERO, 1.0)
	if node is CollisionShape2D and node.shape:
		return node.shape.get_rect()
	if node is CollisionPolygon2D:
		return _around(node.polygon, Vector2.ZERO, 0.0)
	if node is GPUParticles2D and node.emitting:
		return node.visibility_rect
	if node is TileMapLayer and node.tile_set:
		var used: Rect2i = node.get_used_rect()
		if not used.has_area():
			return Rect2()
		var tile: Vector2 = node.tile_set.tile_size
		var rect := Rect2(node.map_to_local(used.position), Vector2.ZERO)
		return rect.expand(node.map_to_local(used.end - Vector2i.ONE)).grow_individual(tile.x / 2, tile.y / 2, tile.x / 2, tile.y / 2)
	if node is MeshInstance2D and node.mesh:
		var box: AABB = node.mesh.get_aabb()
		return Rect2(box.position.x, box.position.y, box.size.x, box.size.y)
	return Rect2()


static func _around(points: PackedVector2Array, offset: Vector2, grow: float) -> Rect2:
	if points.is_empty():
		return Rect2()
	var rect := Rect2(points[0], Vector2.ZERO)
	for point in points:
		rect = rect.expand(point)
	return Rect2(rect.position + offset, rect.size).grow(grow)


func _seen_by_camera(node: VisualInstance3D) -> Rect2:
	var camera := node.get_viewport().get_camera_3d()
	var box := node.get_aabb()
	if camera == null or not box.has_surface():
		return Rect2()
	var rect := Rect2()
	for i in 8:
		var corner := node.global_transform * box.get_endpoint(i)
		if camera.is_position_behind(corner):
			return Rect2()
		var point := camera.unproject_position(corner)
		rect = rect.expand(point) if i else Rect2(point, Vector2.ZERO)
	return node.get_viewport().get_screen_transform() * rect


## The id of what is seen at this point of the canvas: the front one in 2D, else the nearest in 3D.
func pick(root: Node, host: Node, at: Vector2) -> Variant:
	var best: Node = null
	var front := []
	var near := INF
	for node in _nodes(root, host):
		if node is CanvasItem and node.is_visible_in_tree() and not node.get_class() in UNSEEN:
			if not _hit(node, at):
				continue
			# A place without a picture only counts where there is no picture.
			var depth := [int(box_of(node).has_area()), _layer(node), _height(node)]
			# Of two at the same height the later one in the tree is in front.
			if front.is_empty() or depth >= front:
				best = node
				front = depth
		elif node is VisualInstance3D and not node is Light3D and front.is_empty() and node.is_visible_in_tree():
			var far := _distance(node, at)
			if far < near:
				best = node
				near = far
	return str(_meant(best).get_instance_id()) if best else null


func _hit(node: CanvasItem, at: Vector2) -> bool:
	# What it hits with isn't seen: the picture beside it is.
	if node is CollisionShape2D or node is CollisionPolygon2D or node is Path2D:
		return false
	var box := _written(node) if node is Label else box_of(node)
	if box.has_area():
		return box.has_point(on_canvas(node).affine_inverse() * at)
	return node is Node2D and node.get_child_count() == 0 and _mark(node).has_point(at)


## Where a label's words are: its box is often as wide as the screen, and a click beside them means what is behind.
func _written(label: Label) -> Rect2:
	var wide := minf(label.size.x, label.get_minimum_size().x)
	if label.autowrap_mode != TextServer.AUTOWRAP_OFF or label.clip_text:
		wide = label.size.x
	var free := label.size.x - wide
	var left: float = [0.0, free / 2.0, free, 0.0][label.horizontal_alignment]
	return Rect2(left, 0.0, wide, label.size.y)


func _layer(item: CanvasItem) -> int:
	var layer := item.get_canvas_layer_node()
	return layer.layer if layer else 0


func _height(item: CanvasItem) -> int:
	var height := item.z_index
	var above := item.get_parent() as CanvasItem
	while item.z_as_relative and above:
		item = above
		height += item.z_index
		above = item.get_parent() as CanvasItem
	return height


func _distance(node: VisualInstance3D, at: Vector2) -> float:
	var camera := node.get_viewport().get_camera_3d()
	if camera == null:
		return INF
	var point := node.get_viewport().get_screen_transform().affine_inverse() * at
	var from := camera.project_ray_origin(point)
	var back := node.global_transform.affine_inverse()
	var hit: Variant = node.get_aabb().intersects_ray(back * from, back.basis * camera.project_ray_normal(point))
	return INF if hit == null else from.distance_to(node.global_transform * hit)


## A character is a scene of its own, and its picture a part of it: the click means the character.
func _meant(node: Node) -> Node:
	var above := node
	while above:
		var scene := source(above).ends_with("#.") or not above.scene_file_path.is_empty()
		if scene and not _is_shown_scene(above) and (above is Node2D or above is Node3D or above is Control):
			return above
		above = above.get_parent()
	return node


## The scene that runs, or the one Scene view shows alone.
func _is_shown_scene(node: Node) -> bool:
	return node == node.get_tree().current_scene or node.get_parent().has_meta(OURS)


## Hides the game's interface or its debug drawing for a clip; what it gives is hidden no more after it is given back.
func hide(root: Node, host: Node, what: Variant) -> Variant:
	if what is Array:
		for id: String in what:
			var node := instance_from_id(int(id))
			if node:
				node.visible = true
		return null
	var hidden := []
	for node in _nodes(root, host):
		var is_ui := node is CanvasLayer and not node is ParallaxBackground
		if is_ui and what.ui and node.visible:
			node.visible = false
			hidden.append(str(node.get_instance_id()))
	return hidden
