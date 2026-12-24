3. **Draw from the sheet:** load each sheet once before the game starts. PixiJS's own loader doesn't read this kind of sheet
   (one file for several pages), so take its frames out like this, then draw one by its name:

   ```ts
   import { Assets, Spritesheet, type SpritesheetData, type Texture } from "pixi.js";

   /** Every frame of a sheet by its name: `(await sheet("ui"))["ui/gem"]`. */
   export async function sheet(name: string): Promise<Record<string, Texture>> {
     const all: Record<string, Texture> = {};
     const { textures } = await (await fetch(`SpriteSheets/${name}.json`)).json();
     for (const { image, frames } of textures) {
       const byName = Object.fromEntries(frames.map((f: { filename: string }) => [f.filename, f]));
       const data = { frames: byName, meta: { scale: 1 } } as SpritesheetData;
       Object.assign(all, await new Spritesheet(await Assets.load(`SpriteSheets/${image}`), data).parse());
     }
     return all;
   }
   ```

   Loose pictures: `await Assets.load("art/hero.png")`, then `Sprite.from("art/hero.png")`. An SVG is drawn once, at the size it
   says; for a sharper one `Assets.load({ src: "art/log.svg", data: { resolution: 2 } })`. Pixel art:
   `texture.source.scaleMode = "nearest"`.
