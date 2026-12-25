class_name Hud
extends CanvasLayer
## What is seen while playing: the score, the coins towards a shield, and the pause button.

signal pause_pressed

const HAVE := Color(1, 1, 1, 1)
const NOT_YET := Color(0, 0, 0, 0.3)

var _pop: Tween


func show_score(score: int) -> void:
	%Score.text = str(score)
	if score == 0 or not visible:
		return
	%Score.pivot_offset = %Score.size / 2.0
	%Score.scale = Vector2.ONE * 1.18
	if _pop:
		_pop.kill()
	_pop = create_tween()
	_pop.tween_property(%Score, ^"scale", Vector2.ONE, 0.2)


func show_coins(have: int, needed: int) -> void:
	while %Coins.get_child_count() < needed:
		%Coins.add_child(%Coins.get_child(0).duplicate())
	for i in %Coins.get_child_count():
		%Coins.get_child(i).visible = i < needed
		%Coins.get_child(i).modulate = HAVE if i < have else NOT_YET


func _on_pause_pressed() -> void:
	pause_pressed.emit()
