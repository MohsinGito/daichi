class_name Coin
extends Area2D
## Lies there for a while, getting smaller, until somebody takes it.

signal taken(coin: Coin)
signal melted

var _left := 0.0


func _ready() -> void:
	_left = Numbers.coins.stays


func _process(delta: float) -> void:
	_left -= delta
	var share: float = clampf(_left / Numbers.coins.stays, 0.0, 1.0)
	$Sprite.scale.x = 0.55 * cos(_left * 3.0)
	scale = Vector2.ONE * lerpf(0.45, 1.0, share)
	if _left <= 0.0:
		melted.emit()
		queue_free()


func _on_area_entered(_player: Area2D) -> void:
	# Taking it changes what physics is busy with.
	$Shape.set_deferred(&"disabled", true)
	taken.emit(self)
	queue_free()
