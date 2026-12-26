extends CharacterBody3D


func _physics_process(_delta: float) -> void:
	var way := Input.get_vector(&"ui_left", &"ui_right", &"ui_up", &"ui_down")
	velocity = Vector3(way.x, 0, way.y) * Garden.numbers.data.values.hero.speed
	move_and_slide()
