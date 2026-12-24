### In Godot

A sound is a `.wav` (short) or an `.ogg` (music) in the project, played by an `AudioStreamPlayer` that stands in the scene, so the user can
change its `volume_db` by hand:

```gdscript
$Sounds/Coin.pitch_scale = 1.0 + 0.09 * chain
$Sounds/Coin.play()
```

- Music that starts again: `$Music.stream.loop = true` for an `.ogg`, in `_ready`, or `loop=true` in its `.import` file when there is one.
- Buses are Godot's own (Project › Audio, `default_bus_layout.tres`); a player says its own with `bus = &"Music"`. They take the place of
  `audio/events.json` and `audio/buses.json`: don't write those here.
- A page plays nothing before the first click or key. Music that starts with the Start button is always heard.
