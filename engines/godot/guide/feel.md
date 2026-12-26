## In Godot

Each moment is one function the game calls, so a Scenario can play it alone. What it is made of:

- **Particles**: a scene with a `CPUParticles2D` (`one_shot`, `explosiveness = 1`), whose signal `finished` is connected to `queue_free`. Set
  place, colour and amount, `add_child`, `restart()`.
- **Shake**: a script on the `Camera2D` that sets `offset`, less every frame. The interface is in a `CanvasLayer` and stands still.
- **Pops, rising words**: `create_tween()`, `TRANS_BACK` with `EASE_OUT`. Scale from the middle: `pivot_offset = size / 2.0` for a `Control`.
- **A held moment**: slow the whole game, and wait by the clock, not by the game:

```gdscript
Engine.time_scale = 0.2
await get_tree().create_timer(0.7, true, false, true).timeout   # the last `true`: time that isn't slowed
Engine.time_scale = 1.0
```

- **While the game is paused** a tween stands still, unless `create_tween().set_pause_mode(Tween.TWEEN_PAUSE_PROCESS)`.
- **A look for the whole picture**: a shader on a `ColorRect`, its values set by `material.set_shader_parameter(&"heat", 0.5)`.
