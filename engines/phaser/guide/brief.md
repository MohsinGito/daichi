- A literal or named constant where it's used is one the user can change by hand (a size, a speed, a colour, a
  price).
- A scene file is built with `content.scene(...)`, a tuning file is read with `content.config(...)`.
- A thing loaded and used by a plain name (`this.load.audio("jump", …)`, `this.sound.play("jump")`) is linked
  to where it's loaded and used.
