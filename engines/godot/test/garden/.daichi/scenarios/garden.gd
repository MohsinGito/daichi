extends Object

## The first garden, from the menu, as a player gets there.
static func open(daichi) -> Node:
	var menu: Node = await daichi.open()
	await daichi.tap(menu.get_node(^"Lines/Play"))
	await daichi.until(func() -> bool: return daichi.tree.current_scene and daichi.tree.current_scene.name == &"First", "the garden")
	return daichi.tree.current_scene
