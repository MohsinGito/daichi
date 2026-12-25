extends Camera2D
## Stands still, and shakes when something hits.

var _strength := 0.0


func shake(strength: float) -> void:
	_strength = strength


func _process(delta: float) -> void:
	_strength = lerpf(_strength, 0.0, 1.0 - exp(-9.0 * delta))
	offset = Vector2(randf_range(-1.0, 1.0), randf_range(-1.0, 1.0)) * _strength if _strength > 0.2 else Vector2.ZERO
