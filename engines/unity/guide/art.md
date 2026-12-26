3. **Use it:** loose pictures go under `Assets/Art/<kind>/` (`daichi art use <id> --to Assets/Art/ui`). Skip the sheets: Unity packs its own, with a Sprite Atlas. There a
   picture first has to be a sprite: Texture Type **Sprite (2D and UI)** in Unity's Inspector, or, when `unity` works (the `daichi-engine` skill),
   `unity command asset set_import_settings --asset Assets/Art/ui/gem.png --settings '{"textureType":"Sprite"}'`. Look too at Max Size, which shrinks what is larger, and
   for pixel art at Filter Mode **Point** and no compression. A picture that takes the place of another keeps its name and its `.meta`, and everything that shows it
   shows the new one.
