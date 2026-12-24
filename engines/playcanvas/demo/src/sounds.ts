import { type AppBase, Entity } from "playcanvas";
import type { Assets, Sound } from "./assets";

const MUTED = "tipsy-cargo.muted";

/** Every sound of the game, one slot each on one entity. */
export class Sounds {
  private readonly entity = new Entity("Sounds");

  constructor(app: AppBase, assets: Assets) {
    this.entity.addComponent("sound", { positional: false, volume: 1 });
    const { sound } = this.entity;
    sound?.addSlot("music", { asset: assets.sound.music.id, volume: 0.32, loop: true });
    sound?.addSlot("drop", { asset: assets.sound.drop.id, volume: 0.5 });
    sound?.addSlot("land", { asset: assets.sound.land.id, volume: 0.9 });
    sound?.addSlot("perfect", { asset: assets.sound.perfect.id, volume: 0.6, overlap: true });
    sound?.addSlot("splash", { asset: assets.sound.splash.id, volume: 0.8, overlap: true });
    sound?.addSlot("horn", { asset: assets.sound.horn.id, volume: 0.55 });
    sound?.addSlot("win", { asset: assets.sound.win.id, volume: 0.6 });
    sound?.addSlot("lose", { asset: assets.sound.lose.id, volume: 0.6 });
    sound?.addSlot("tap", { asset: assets.sound.tap.id, volume: 0.5 });
    app.root.addChild(this.entity);
    this.muted = localStorage.getItem(MUTED) === "yes";
  }

  /** `pitch` 1 is as it was made. */
  play(sound: Sound, pitch = 1) {
    const slot = this.entity.sound?.slot(sound);
    if (!slot) return;
    slot.pitch = pitch;
    slot.play();
  }

  /** The music goes on from where it is. */
  music() {
    if (!this.entity.sound?.isPlaying("music")) this.play("music");
  }

  get muted(): boolean {
    return this.entity.sound?.volume === 0;
  }

  set muted(on: boolean) {
    if (this.entity.sound) this.entity.sound.volume = on ? 0 : 1;
    localStorage.setItem(MUTED, on ? "yes" : "no");
  }
}
