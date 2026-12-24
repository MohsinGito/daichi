extends Node
## Only in the copy the engines' test plays: `godot("main.score")` in the page gives what an
## expression in GDScript does, with `main` the running scene and `ms` the game's own time.

var _callback: JavaScriptObject
var _ms := 0.0


func _ready() -> void:
	if OS.has_feature("web"):
		_callback = JavaScriptBridge.create_callback(_asked)
		JavaScriptBridge.get_interface("window").godotProbe = _callback
		JavaScriptBridge.eval("window.godot = (what) => { const out = {}; godotProbe(what, out); return JSON.parse(out.value); }", true)


func _process(delta: float) -> void:
	_ms += delta * 1000.0


func _asked(args: Array) -> void:
	var expression := Expression.new()
	expression.parse(args[0], ["main", "ms", "root"])
	args[1].value = JSON.stringify(expression.execute([get_tree().current_scene, _ms, get_tree().root], self))
