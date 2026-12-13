import Phaser from "phaser";
import { characters } from "../content-loader/characters";
import { bootFinished, takePendingStart } from "./api";

/** Every picture the arena uses, loaded under its content path so content files find it at once. */
const IMAGES = [
  "assets/backgrounds/bg_sky.png",
  "assets/backgrounds/bg_mid.png",
  "assets/backgrounds/ground.png",
  "assets/backgrounds/fence.png",
  "assets/ui/panel.png",
  "assets/ui/button.png",
  "assets/ui/button_dark.png",
  "assets/ui/ribbon.png",
  "assets/ui/bar_frame.png",
  "assets/ui/chip.png",
  "assets/props/coin.png",
  "assets/props/heart.png",
  "assets/props/icon_fork.png",
  "assets/props/icon_boots.png",
  "assets/props/icon_heart_plus.png",
  "assets/backgrounds/cloud_big.png",
  "assets/backgrounds/cloud_mid.png",
  "assets/backgrounds/cloud_small.png",
  "assets/backgrounds/cloud_wisp.png",
  "assets/backgrounds/windmill_wheel.png",
  "assets/effects/eclipse_ring.png",
  ...["streak", "glow", "star", "debris", "smoke", "scale"].map((p) => `assets/effects/particles/${p}.png`),
  // Flipbooks: 8 frames each (effects/<name>/<name>_01.png …).
  ...["hit", "crit", "slash", "dust", "poof", "slam", "rage"].flatMap((fx) =>
    Array.from({ length: 8 }, (_, i) => `assets/effects/${fx}/${fx}_${String(i + 1).padStart(2, "0")}.png`),
  ),
];

/** The Cowgirl made for this game; the older illustration rig stands in until she's baked. */
export function heroCharacter(): string {
  return characters.ids().includes("cowgirl-hero") ? "cowgirl-hero" : "cowgirl";
}

/** Each moment's sound, played by its feel file's `sound` layer. */
const SOUNDS = ["swing", "hit", "crit", "pop", "coin", "slam", "clear", "hurt", "jump"];

export const CHARACTERS = ["boarlet", "pangolin", "mothqueen"];

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    for (const path of IMAGES) this.load.image(path, path);
    for (const key of SOUNDS) this.load.audio(key, `assets/audio/${key}.mp3`);
    // A picture that isn't drawn yet just stays out; the game still runs.
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) =>
      console.warn(`[boot] missing ${file.key}`),
    );
  }

  async create(): Promise<void> {
    await characters.load([heroCharacter(), ...CHARACTERS]);
    bootFinished();
    this.scene.start("arena", takePendingStart() ?? {});
  }
}
