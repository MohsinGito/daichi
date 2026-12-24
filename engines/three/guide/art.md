3. **Draw it:** a Three.js game loads the loose pictures; sheets are for 2D engines, so skip the packing unless your code
   reads them itself. A content file names a picture by its path in the served folder and loads it when first needed. In code
   it is a texture, whose colours are only right with its colour space said:

   ```ts
   const bark = await new TextureLoader().loadAsync("assets/tree/bark.png");
   bark.colorSpace = SRGBColorSpace;
   ```
