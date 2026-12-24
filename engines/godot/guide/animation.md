A small figure can be a scene with a few `Sprite2D`s, moved by tweens or an `AnimationPlayer`. One made in Daichi (the rest of this skill)
plays in Godot as pictures: every move, drawn ahead, as Godot's own `SpriteFrames`.

```sh
daichi anim export hero --moves idle,run,hurt --to art/hero     # writes hero.png, hero.sheet.json and hero.frames.tres
```

`hero.frames.tres` is the `sprite_frames` of an `AnimatedSprite2D`, with the feet at its origin. It is made again by itself when the user changes a
move, so don't edit it.

```gdscript
@onready var hero: AnimatedSprite2D = $Hero

func _ready() -> void:
	hero.play(&"run")                      # with an outfit: &"run--winter"
	hero.frame_changed.connect(_on_frame)


## The beats of a move: a foot on the ground, the moment of a hit.
func _on_frame() -> void:
	var beats: Dictionary = hero.sprite_frames.get_meta("beats", {})
	for beat in beats.get(hero.animation.get_slice("--", 0), []):
		if beat.frame == hero.frame:
			print(beat.kind, " ", beat.value)
```

Only the moves and outfits the game uses, and no larger than it is seen (`--scale 0.5`): all of them together are big. A change of outfit is
another animation, not a part put on. Moves don't blend into each other.
