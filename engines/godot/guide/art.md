3. **Draw it:** the loose pictures go in the project (`art/`), `.png`, `.webp` or `.svg`; Godot packs what it needs itself, so skip the sheets.
   In a scene a picture is `[ext_resource type="Texture2D" path="res://art/coin.svg" id="2"]`, in code `preload("res://art/coin.svg")`. A box
   that must stretch is a `StyleBoxTexture` or a `NinePatchRect` with its margins. Pixel art needs
   `textures/canvas_textures/default_texture_filter=0` under `[rendering]`.
   An `.svg` becomes pixels at the size it is drawn at: draw it at twice the size it is seen, and give its node `scale = Vector2(0.5, 0.5)`, or
   it is blurred on a phone.
   The game must not read a picture from a path with `Image.load`: only what is a resource is in the page.
