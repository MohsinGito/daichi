class_name Player
extends Area2D
## Runs with the keys or a gamepad, or goes where a finger drags it, wherever the finger is.

signal hit
signal shield_broke
signal close_call(creep: Creep)

## Half of what is seen of it: so far it stays from the edges.
const HALF := Vector2(27, 34)

var has_shield := false:
	set(value):
		has_shield = value
		$Shield.visible = value

## Where the finger wants it.
var _wanted := Vector2.ZERO
## For a moment after the shield broke nothing hits.
var _safe_for := 0.0

@onready var _sprite: AnimatedSprite2D = $Sprite


func _ready() -> void:
	stop()


func start(at: Vector2) -> void:
	position = at
	_wanted = at
	_safe_for = 0.0
	has_shield = false
	rotation = 0.0
	show()
	$Trail.restart()
	$Shape.set_deferred(&"disabled", false)
	set_process(true)
	set_process_unhandled_input(true)


func stop() -> void:
	hide()
	# Physics may be in the middle of telling who touches whom.
	$Shape.set_deferred(&"disabled", true)
	set_process(false)
	set_process_unhandled_input(false)


func _process(delta: float) -> void:
	var before := position
	var keys := Input.get_vector(&"move_left", &"move_right", &"move_up", &"move_down")
	if keys:
		position += keys * Numbers.player.speed * delta
		_wanted = position
	else:
		position = position.move_toward(_wanted, Numbers.player.finger_speed * delta)
	position = _inside(position)
	_look(position - before)
	_safe_for = maxf(_safe_for - delta, 0.0)
	_sprite.visible = fmod(_safe_for, 0.2) < 0.1


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventScreenDrag:
		_wanted = _inside(_wanted + event.relative)


func _inside(at: Vector2) -> Vector2:
	return at.clamp(HALF, get_viewport_rect().size - HALF)


## Turns its picture the way it goes.
func _look(way: Vector2) -> void:
	$Trail.emitting = way.length() > 0.5
	if way.length() <= 0.5:
		_sprite.stop()
		return
	_sprite.play(&"run" if absf(way.x) >= absf(way.y) else &"up")
	if _sprite.animation == &"run":
		_sprite.flip_h = way.x < 0.0
		_sprite.flip_v = false
	else:
		_sprite.flip_v = way.y > 0.0


func _on_body_entered(creep: Creep) -> void:
	if _safe_for > 0.0:
		return
	creep.has_touched = true
	if not has_shield:
		stop()
		hit.emit()
		return
	has_shield = false
	_safe_for = 1.0
	shield_broke.emit()


func _on_near_body_exited(creep: Creep) -> void:
	if visible and not creep.has_touched:
		close_call.emit(creep)
