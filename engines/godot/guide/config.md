One autoload hands the numbers of every tuning file to every script:

```gdscript
# autoload/numbers.gd, in project.godot: [autoload] Numbers="*res://autoload/numbers.gd"
extends Node

var _player: JSON = preload("res://tuning/player.tuning.json")   # `var`: Godot writes the numbers of a `const` into the script, for good
var _creeps: JSON = preload("res://tuning/creeps.tuning.json")

var player: Dictionary:
	get:
		return _player.data.values

var creeps: Dictionary:
	get:
		return _creeps.data.values
```

```gdscript
position += keys * Numbers.player.speed * delta      # read where it is used, so a slider counts at once
$CreepTimer.start(Numbers.creeps.every)              # a Timer: each time it starts
var needed := int(Numbers.creeps.most)               # every number is a float
```

A copy in a variable (`var speed = Numbers.player.speed` in `_ready`) never hears of a change. Where only the next one can change, say so
in `says`: "Counts for creeps that come in from now on."

Daichi sets Godot's chance (`seed()`) before each Scenario, so `randf()`, `randi_range()` and `pick_random()` give the same again. A
`RandomNumberGenerator` of your own needs its own fixed seed.
