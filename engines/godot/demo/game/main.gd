class_name Main
extends Node2D
## The whole game: the title, one round after another, and what a round is worth.

enum Phase { TITLE, PLAYING, OVER }

const CREEP := preload("res://game/creep.tscn")
const COIN := preload("res://game/coin.tscn")
const POPUP := preload("res://effects/popup.tscn")
const BURST := preload("res://effects/burst.tscn")

const WHITE := Color("ffffff")
const GOLD := Color("ffd76a")
const APRICOT := Color("f4b183")
const SKY := Color("9fe8ff")
## Creeps come in from so far outside the screen.
const OUTSIDE := 70.0

var phase := Phase.TITLE
var score := 0:
	set(value):
		if value != score or value == 0:
			score = value
			_hud.show_score(score)
## Coins taken since the last one melted away: each is worth one more, up to five.
var chain := 0
## Coins towards the next shield.
var towards_shield := 0:
	set(value):
		towards_shield = value
		_hud.show_coins(value, int(Numbers.coins.for_shield))
## How long this round has gone on.
var seconds := 0.0

@onready var _player: Player = $Player
@onready var _field: Node2D = $Field
@onready var _hud: Hud = $Hud


func _ready() -> void:
	show_title()


func _process(delta: float) -> void:
	if phase == Phase.PLAYING:
		var before := int(seconds)
		seconds += delta
		score += int(seconds) - before
	var warm: float = $Background/Color.material.get_shader_parameter(&"heat")
	$Background/Color.material.set_shader_parameter(&"heat", move_toward(warm, heat(), delta * 0.5))


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed(&"start_game") and phase != Phase.PLAYING:
		start_round()
	elif event.is_action_pressed(&"pause") and phase == Phase.PLAYING:
		$Pause.open()


## How hard it is now, from 0 to 1.
func heat() -> float:
	return clampf(seconds / Numbers.creeps.hardest_after, 0.0, 1.0)


func show_title() -> void:
	phase = Phase.TITLE
	seconds = 0.0
	_player.stop()
	_hud.hide()
	$Result.hide()
	$Title.open()
	$Music.stop()
	$CoinTimer.stop()
	$CreepTimer.start(0.6)


func start_round() -> void:
	phase = Phase.PLAYING
	for thing in _field.get_children():
		thing.queue_free()
	seconds = 0.0
	score = 0
	chain = 0
	towards_shield = 0
	_player.start(get_viewport_rect().size * Vector2(0.5, 0.6))
	$Title.hide()
	$Result.hide()
	_hud.show()
	$Music.play()
	$Sounds/Start.play()
	$CreepTimer.start(1.2)
	$CoinTimer.start(1.0)


## One more creep, from anywhere around the field.
func send_creep() -> Creep:
	var creep: Creep = CREEP.instantiate()
	var around := Rect2(Vector2.ZERO, get_viewport_rect().size).grow(OUTSIDE)
	var along := randf() * (around.size.x + around.size.y)
	var at := Vector2(along, 0.0) if along < around.size.x else Vector2(0.0, along - around.size.x)
	creep.position = around.position + (at if randf() < 0.5 else around.size - at)
	var goal := around.get_center() + around.size * Vector2(randf() - 0.5, randf() - 0.5) * 0.6
	if phase == Phase.PLAYING and randf() < Numbers.creeps.aimed:
		goal = _player.position
	creep.heading = creep.position.angle_to_point(goal)
	creep.kind = [&"walk", &"swim", &"fly"].pick_random()
	creep.speed = lerpf(Numbers.creeps.speed, Numbers.creeps.speed_hardest, heat()) * randf_range(0.85, 1.15)
	_field.add_child(creep)
	return creep


func drop_coin(at := Vector2.INF) -> Coin:
	var coin: Coin = COIN.instantiate()
	var room := get_viewport_rect().size
	if at == Vector2.INF:
		at = Vector2(randf_range(50.0, room.x - 50.0), randf_range(110.0, room.y - 60.0))
	coin.position = at
	coin.taken.connect(_on_coin_taken)
	coin.melted.connect(func() -> void: chain = 0)
	# A creep that hits may bring one along, in the middle of physics.
	_field.add_child.call_deferred(coin)
	return coin


func _popup(text: String, at: Vector2, color: Color) -> void:
	var popup: Popup2D = POPUP.instantiate()
	$Effects.add_child(popup)
	popup.open(text, at, color)


func _burst(at: Vector2, color: Color, amount: int) -> void:
	var burst: CPUParticles2D = BURST.instantiate()
	burst.position = at
	burst.color = color
	burst.amount = amount
	$Effects.add_child(burst)
	burst.restart()


func _on_creep_timer_timeout() -> void:
	send_creep()
	$CreepTimer.start(1.1 if phase != Phase.PLAYING else lerpf(Numbers.creeps.every, Numbers.creeps.every_hardest, heat()))


func _on_coin_timer_timeout() -> void:
	drop_coin()
	$CoinTimer.start(Numbers.coins.every)


func _on_coin_taken(coin: Coin) -> void:
	chain = mini(chain + 1, 5)
	score += chain
	_popup("+%d" % chain, coin.position, GOLD)
	_burst(coin.position, GOLD, 10)
	$Sounds/Coin.pitch_scale = 1.0 + 0.09 * (chain - 1)
	$Sounds/Coin.play()
	if _player.has_shield:
		return
	towards_shield += 1
	if towards_shield >= Numbers.coins.for_shield:
		_player.has_shield = true
		_popup("Shield!", _player.position - Vector2(0, 50), SKY)
		$Sounds/ShieldUp.play()


func _on_player_close_call(creep: Creep) -> void:
	if phase != Phase.PLAYING:
		return
	score += int(Numbers.player.close_call)
	_popup("Close! +%d" % Numbers.player.close_call, (creep.position + _player.position) / 2.0, WHITE)
	$Sounds/Close.play()


func _on_player_shield_broke() -> void:
	towards_shield = 0
	_burst(_player.position, SKY, 28)
	$Camera.shake(10.0)
	$Sounds/ShieldBreak.play()
	for thing in _field.get_children():
		if thing is Creep and thing.position.distance_to(_player.position) < 220.0:
			thing.fling(_player.position)


func _on_player_hit() -> void:
	phase = Phase.OVER
	var is_best: bool = Save.score(score)
	$CoinTimer.stop()
	$Music.stop()
	$Sounds/GameOver.play()
	$Camera.shake(18.0)
	_burst(_player.position, APRICOT, 40)
	Engine.time_scale = 0.2
	await get_tree().create_timer(0.7, true, false, true).timeout
	Engine.time_scale = 1.0
	_hud.hide()
	$Result.open(score, Save.best, is_best)
