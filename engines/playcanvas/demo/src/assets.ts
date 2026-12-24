import { type AppBase, Asset, AssetListLoader, CanvasFont, Color } from "playcanvas";

const PICTURES = [
  "button",
  "crate",
  "heart",
  "heart-lost",
  "logo",
  "long",
  "panel",
  "pill",
  "puff",
  "safe",
  "sound-off",
  "sound-on",
  "spark",
  "star",
  "star-empty",
  "tall",
] as const;
const SOUNDS = [
  "drop",
  "horn",
  "land",
  "lose",
  "music",
  "perfect",
  "splash",
  "tap",
  "win",
] as const;

export type Picture = (typeof PICTURES)[number];
export type Sound = (typeof SOUNDS)[number];

export interface Assets {
  picture: Record<Picture, Asset>;
  sound: Record<Sound, Asset>;
  font: CanvasFont;
}

const byName = <Name extends string>(names: readonly Name[], assets: Asset[]) =>
  Object.fromEntries(names.map((name, i) => [name, assets[i]])) as Record<Name, Asset>;

/** Everything the game shows and plays, there before its first frame. */
export async function loadAssets(app: AppBase): Promise<Assets> {
  const pictures = PICTURES.map(
    (name) => new Asset(name, "texture", { url: `art/${name}.png` }, { srgb: true }),
  );
  const sounds = SOUNDS.map(
    (name) =>
      new Asset(name, "audio", { url: `sounds/${name}.${name === "music" ? "mp3" : "wav"}` }),
  );
  await Promise.all([
    new Promise<void>((resolve) => {
      new AssetListLoader([...pictures, ...sounds], app.assets).load(() => resolve());
    }),
    document.fonts.load("600 64px Fredoka"),
  ]);
  const font = new CanvasFont(app, {
    fontName: "Fredoka",
    fontWeight: "600",
    fontSize: 96,
    color: Color.WHITE,
    width: 1024,
    height: 1024,
  });
  font.createTextures("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 !?.,:/'+×");
  return { picture: byName(PICTURES, pictures), sound: byName(SOUNDS, sounds), font };
}
