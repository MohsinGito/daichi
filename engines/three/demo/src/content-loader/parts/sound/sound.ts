// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * Plays sound events with Web Audio, no engine needed: loads and decodes a clip on first use, lowers
 * the buses that duck under it, and fades from one music track to the next. Browsers keep sound
 * off until the player's first tap or key; what loops starts then.
 */
import type { SoundEvents, SoundPlay } from "./audio";

export interface SoundOptions {
  /** Where a clip is served. */
  url: (clip: string) => string;
  warn: (message: string) => void;
  /** Called with each event that is played. */
  played?: (id: string) => void;
}

/** One sound asked for. It has no source while its clip still loads. */
interface Voice {
  id: string;
  gain?: GainNode;
  source?: AudioBufferSourceNode;
  stopped?: boolean;
}

/** What every sound of a bus goes through: the bus's volume, then what holds it down for now. */
interface Bus {
  volume: GainNode;
  gate: GainNode;
  /** How far each sound that plays now ducks it. */
  ducks: number[];
}

const GESTURES = ["pointerdown", "pointerup", "keydown"];

export class SoundPlayer {
  private context: BaseAudioContext | undefined;
  private out: AudioNode | undefined;
  private buses = new Map<string, Bus>();
  private clips = new Map<string, Promise<AudioBuffer | undefined>>();
  private music: Voice | undefined;
  private muted = false;

  constructor(
    private readonly events: SoundEvents,
    private readonly options: SoundOptions,
  ) {
    if (typeof window === "undefined") return;
    const start = () => {
      const context = this.audio();
      if (!(context instanceof AudioContext)) return;
      void context.resume().then(() => {
        for (const g of GESTURES) window.removeEventListener(g, start);
      });
    };
    for (const g of GESTURES) window.addEventListener(g, start);
  }

  /** Plays through `node` from now on, so another mixer's volume and mute count here too. */
  connect(node: AudioNode): void {
    this.stopMusic(0);
    this.out = node;
    this.context = node.context;
    this.buses.clear();
    this.clips.clear();
  }

  /** Plays a sound event. What it returns stops it (one with `loop` goes on until then). */
  play(id: string): () => void {
    const voice: Voice = { id };
    const play = this.pick(id);
    if (play) void this.start(voice, play);
    return () => this.stop(voice, 30);
  }

  /** Plays a sound event over and over, fading over from the track that plays now. */
  playMusic(id: string): void {
    if (this.music?.id === id) return;
    const play = this.pick(id);
    if (!play) return;
    this.stopMusic(play.fade || undefined);
    this.music = { id };
    void this.start(this.music, { ...play, loop: true });
  }

  stopMusic(fade = 400): void {
    if (this.music) this.stop(this.music, fade);
    this.music = undefined;
  }

  /** Sets a bus's volume, 0 to 1 (`master` is everything). */
  volume(bus: string, level: number): void {
    this.events.setBusVolume(bus, level);
    this.refresh();
  }

  mute(muted: boolean): void {
    this.muted = muted;
    const master = this.buses.get("master");
    if (master) master.gate.gain.value = muted ? 0 : 1;
  }

  /** Brings what plays now to the volumes its buses have. */
  refresh(): void {
    for (const [name, { volume }] of this.buses)
      volume.gain.setTargetAtTime(this.events.busLevel(name), volume.context.currentTime, 0.02);
  }

  private pick(id: string): SoundPlay | undefined {
    if (!this.events.has(id)) this.options.warn(`no sound event "${id}" in audio/events.json`);
    const play = this.events.pick(id);
    if (play) this.options.played?.(id);
    return play;
  }

  private audio(): BaseAudioContext {
    this.context ??= new AudioContext();
    return this.context;
  }

  private bus(name: string): Bus {
    const known = this.buses.get(name);
    if (known) return known;
    const context = this.audio();
    const bus: Bus = { volume: context.createGain(), gate: context.createGain(), ducks: [] };
    bus.volume.gain.value = this.events.busLevel(name);
    if (name === "master" && this.muted) bus.gate.gain.value = 0;
    const next = name === "master" ? (this.out ?? context.destination) : this.bus("master").volume;
    bus.volume.connect(bus.gate).connect(next);
    this.buses.set(name, bus);
    return bus;
  }

  private clip(name: string): Promise<AudioBuffer | undefined> {
    let clip = this.clips.get(name);
    if (!clip) {
      const url = this.options.url(name);
      const context = this.audio();
      clip = fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.arrayBuffer();
        })
        .then((data) => context.decodeAudioData(data))
        .catch((err: unknown) => {
          this.options.warn(`could not load ${url}: ${err instanceof Error ? err.message : err}`);
          return undefined;
        });
      this.clips.set(name, clip);
    }
    return clip;
  }

  private async start(voice: Voice, play: SoundPlay): Promise<void> {
    const buffer = await this.clip(play.clip);
    if (!buffer || voice.stopped) return;
    const context = this.audio();
    // Before the first tap nothing is heard: a short sound is over by then.
    const silent = context.state === "suspended" && !navigator.userActivation?.hasBeenActive;
    if (silent && !play.loop) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = play.loop;
    source.playbackRate.value = play.rate;
    const gain = context.createGain();
    const t = context.currentTime;
    gain.gain.setValueAtTime(play.fade > 0 ? 0 : play.volume, t);
    if (play.fade > 0) gain.gain.linearRampToValueAtTime(play.volume, t + play.fade / 1000);
    source.connect(gain).connect(this.bus(play.bus).volume);
    source.start();
    voice.gain = gain;
    voice.source = source;
    this.duck(play.bus, source);
  }

  private stop(voice: Voice, fade: number): void {
    voice.stopped = true;
    const { gain, source } = voice;
    if (!gain || !source) return;
    const t = gain.context.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + fade / 1000);
    source.stop(t + fade / 1000 + 0.05);
  }

  /** Lowers the buses that duck under `bus` while `source` plays. */
  private duck(bus: string, source: AudioBufferSourceNode): void {
    for (const { bus: name, amount, fade } of this.events.duckedBy(bus)) {
      const { gate, ducks } = this.bus(name);
      const settle = () =>
        gate.gain.setTargetAtTime(Math.min(1, ...ducks), gate.context.currentTime, fade / 3000);
      ducks.push(amount);
      settle();
      source.addEventListener("ended", () => {
        ducks.splice(ducks.indexOf(amount), 1);
        settle();
      });
    }
  }
}
