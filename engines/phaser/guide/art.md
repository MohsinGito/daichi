3. **Draw from the sheet:** game code loads each sheet once in `preload`,
   `this.load.multiatlas("ui", "assets/SpriteSheets/ui.json", "assets/SpriteSheets/")`, and draws a frame by
   its path without `.png`: `this.add.image(x, y, "ui", "ui/gem")`. Content files keep the picture's path and draw it from
   the sheet by themselves once that is loaded.
