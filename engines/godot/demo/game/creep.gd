class_name Creep
extends RigidBody2D
## Crosses the field once. Walkers are slow, swimmers weave, and flyers come straight and fast.

const HOW_FAST := { walk = 0.8, swim = 1.0, fly = 1.4 }

var kind := &"walk"
var heading := 0.0
var speed := 200.0
## It ran into the player, so getting away from it is no close call.
var has_touched := false

var _age := 0.0


func _ready() -> void:
	$Sprite.play(kind)
	speed *= HOW_FAST[kind]
	_go()


func _physics_process(delta: float) -> void:
	_age += delta
	if kind == &"swim":
		_go()


func _go() -> void:
	var weaving := sin(_age * 4.0) * 0.6 if kind == &"swim" else 0.0
	rotation = heading + weaving
	linear_velocity = Vector2.from_angle(rotation) * speed


## Away from a shield that broke.
func fling(from: Vector2) -> void:
	kind = &"fly"
	heading = from.angle_to_point(position)
	speed = 900.0
	$Shape.set_deferred(&"disabled", true)
	_go()


func _on_screen_exited() -> void:
	queue_free()
