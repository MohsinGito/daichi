3. **Draw it:** a PlayCanvas game loads loose pictures, each as an asset, before the game starts:

   ```ts
   const bark = new Asset("bark", "texture", { url: "art/bark.png" }, { srgb: true }); // srgb: colours as painted
   await new Promise<void>((done) => new AssetListLoader([bark], app.assets).load(() => done()));

   const material = new StandardMaterial();
   material.diffuseMap = bark.resource as Texture;
   material.update();
   ```

   On the user interface it is an element's `textureAsset: bark.id`. When the file changes, the running game shows the new picture at once.

   A model (`.glb`) is a `container` asset: `instantiateRenderEntity()` gives an entity to add. A sheet with a `.json` beside it isn't
   read here: skip the packing, or make a `TextureAtlas` from it in your own code.
