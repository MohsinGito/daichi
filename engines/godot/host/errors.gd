extends Logger
## Hears every error and warning, with the lines of script it came through. Godot 4.5 and newer.

## `kind` is "script", "error" or "warning"; `lines` are `res://hero.gd:12 in _process`.
signal heard(kind: String, text: String, lines: PackedStringArray)

## Lines of Daichi's own scripts say nothing to anybody.
const OURS := "res://.daichi/local/kit/"


func _log_error(function: String, file: String, line: int, code: String, rationale: String, _editor_notify: bool, error_type: int, backtraces: Array[ScriptBacktrace]) -> void:
	var lines := PackedStringArray()
	for trace in backtraces:
		for i in trace.get_frame_count():
			if not trace.get_frame_file(i).begins_with(OURS):
				lines.append("%s:%d in %s" % [trace.get_frame_file(i), trace.get_frame_line(i), trace.get_frame_function(i)])
	# Of a script that can't be read this is the only line.
	var here := "%s:%d" % [file, line]
	if lines.is_empty() or file.begins_with("res://") and not lines[0].begins_with(here):
		lines.insert(0, here if file.begins_with("res://") else "%s in %s" % [here, function])
	var kind: String = { ERROR_TYPE_SCRIPT: "script", ERROR_TYPE_WARNING: "warning" }.get(error_type, "error")
	# It may come from another thread.
	heard.emit.call_deferred(kind, rationale if rationale else code, lines)
