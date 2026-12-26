import type { StaticSound } from "@babylonjs/core/AudioV2/abstractAudio/staticSound";
import { CreateAudioEngineAsync } from "@babylonjs/core/AudioV2/webAudio/webAudioEngine";
import { settings } from "./settings";

const FILES = {
  gem: "gem.mp3",
  jump: "jump.mp3",
  land: "land.mp3",
  bounce: "bounce.mp3",
  bonk: "bonk.mp3",
  fall: "fall.mp3",
  flag: "flag.mp3",
  tap: "tap.mp3",
  win: "win.mp3",
  star: "star.mp3",
  roll: "roll.wav",
  music: "music.mp3",
};
export type SoundName = keyof typeof FILES;

const LOOPS: SoundName[] = ["roll", "music"];

export class Sounds {
  private readonly sounds = new Map<SoundName, StaticSound>();
  private isOn = localStorage.getItem("gem-roller.sound") !== "off";

  async load(): Promise<void> {
    const audio = await CreateAudioEngineAsync({ disableDefaultUI: true });
    await Promise.all(
      Object.entries(FILES).map(async ([name, file]) => {
        const loop = LOOPS.includes(name as SoundName);
        const options = { loop, maxInstances: loop ? 1 : 4 };
        const sound = await audio.createSoundAsync(name, `sounds/${file}`, options);
        this.sounds.set(name as SoundName, sound);
      }),
    );
    // A page makes no noise before the player touched it: a loop then begins by itself.
    this.apply();
    for (const name of LOOPS) this.sounds.get(name)?.play();
  }

  /** `pitch`: 1 as it is, 2 an octave higher. */
  play(name: SoundName, { volume = 1, pitch = 1 } = {}): void {
    const sound = this.sounds.get(name);
    if (!sound || !this.isOn) return;
    sound.playbackRate = pitch;
    sound.play({ volume: volume * settings.sound.effects });
  }

  /** How loud the marble rolls, from 0 to 1. */
  roll(speed: number): void {
    const roll = this.sounds.get("roll");
    if (!roll) return;
    roll.volume = this.isOn ? speed * 0.5 * settings.sound.effects : 0;
    roll.playbackRate = 0.7 + speed * 0.7;
  }

  get on(): boolean {
    return this.isOn;
  }

  set on(on: boolean) {
    this.isOn = on;
    localStorage.setItem("gem-roller.sound", on ? "on" : "off");
    this.apply();
  }

  /** Again when it is switched. */
  private apply(): void {
    const music = this.sounds.get("music");
    if (music) music.volume = this.isOn ? settings.sound.music : 0;
    this.roll(0);
  }
}
