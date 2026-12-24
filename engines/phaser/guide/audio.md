### In Phaser

A few sounds are fine the plain way: `this.load.audio("coin", …)`, then `this.sound.play("coin", { volume: 0.6 })`.
Volume and rate as literals let the user mix by hand.

With the `sound` part, tell the loader once who plays an effect's sounds: `content.sounds((id) => sound.play(id))`.
`sound.connect(this.sound.destination)` sends it all through Phaser's own sound, so its volume and mute count here too.
