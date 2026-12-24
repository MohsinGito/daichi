/**
 * All the sound of the page, whatever plays it (dev only): Web Audio, and `<audio>` and `<video>`.
 * Daichi can stop it where it is, make it silent, and put it in a clip.
 *
 * What a game connects to its speakers goes through one volume of ours first. Contexts that make
 * no sound (`OfflineAudioContext`) are left alone. A game isn't told that Daichi stopped its sound:
 * it would try to start it again, or show the player a button for it.
 */

export interface PageSound {
  /** Everything stops where it is, or goes on. */
  hold(on: boolean): void;
  /** Nothing is heard from here on. */
  silence(): void;
  /** Calls `run` with the address of each `<audio>` the game plays. */
  onPlay(run: (address: string) => void): void;
  /** What is heard, for a clip; nothing when the page plays nothing yet. */
  stream(): MediaStream | undefined;
}

interface Speaker {
  volume: GainNode;
  /** It played when the page was held, or the game asked it to since. */
  goesOn: boolean;
  /** Settle the game's `resume()` calls that came while held. */
  resumed: (() => void)[];
}

export function installSound(): PageSound {
  let held = false;
  let silent = false;
  const speakers = new Map<BaseAudioContext, Speaker>();
  const { connect, disconnect } = AudioNode.prototype as unknown as Record<
    "connect" | "disconnect",
    (this: AudioNode, ...args: unknown[]) => AudioNode
  >;
  const { suspend, resume, close } = AudioContext.prototype;
  const { play, pause } = HTMLMediaElement.prototype;

  // --- Web Audio ---
  const speaker = (context: AudioContext): Speaker => {
    let s = speakers.get(context);
    if (!s) {
      const volume = context.createGain();
      volume.gain.value = silent ? 0 : 1;
      connect.call(volume, context.destination);
      s = { volume, goesOn: false, resumed: [] };
      speakers.set(context, s);
      const stoppedByUs = (e: Event) => {
        if (held && s?.goesOn) e.stopImmediatePropagation();
      };
      context.addEventListener("statechange", stoppedByUs, true);
      if (held) stop(context, s);
      mix?.add(volume);
    }
    return s;
  };
  const stop = (context: AudioContext, s: Speaker) => {
    s.goesOn = context.state === "running";
    void suspend.call(context);
  };
  const through = (node: AudioNode, to: unknown) => {
    const { context } = node;
    return context instanceof AudioContext && to === context.destination
      ? speaker(context).volume
      : to;
  };
  Object.assign(AudioNode.prototype, {
    connect(this: AudioNode, to: unknown, ...rest: unknown[]) {
      connect.call(this, through(this, to), ...rest);
      return to;
    },
    disconnect(this: AudioNode, to?: unknown, ...rest: unknown[]) {
      if (to === undefined) return disconnect.call(this);
      return disconnect.call(this, through(this, to), ...rest);
    },
  });
  const state = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "state")?.get;
  Object.defineProperty(AudioContext.prototype, "state", {
    configurable: true,
    enumerable: true,
    get(this: AudioContext) {
      return held && speakers.get(this)?.goesOn ? "running" : state?.call(this);
    },
  });
  AudioContext.prototype.suspend = function () {
    const s = speakers.get(this);
    if (s) s.goesOn = false;
    return suspend.call(this);
  };
  AudioContext.prototype.close = function () {
    speakers.delete(this);
    return close.call(this);
  };
  AudioContext.prototype.resume = function () {
    const s = held ? speakers.get(this) : undefined;
    if (!s) return resume.call(this);
    s.goesOn = true;
    return new Promise((done) => s.resumed.push(done));
  };

  // --- <audio> and <video> ---
  const playing = new Set<HTMLMediaElement>();
  /** The ones to go on with, and what the game waits for from `play()`. */
  const waiting = new Map<HTMLMediaElement, (() => void)[]>();
  const hears: ((address: string) => void)[] = [];
  HTMLMediaElement.prototype.play = function () {
    if (silent) this.muted = true;
    if (this instanceof HTMLAudioElement) for (const run of hears) run(this.currentSrc || this.src);
    if (held) {
      return new Promise((done) => {
        waiting.set(this, [...(waiting.get(this) ?? []), done]);
      });
    }
    playing.add(this);
    mix?.addMedia(this);
    return play.call(this);
  };
  HTMLMediaElement.prototype.pause = function () {
    waiting.delete(this);
    playing.delete(this);
    pause.call(this);
  };

  // --- for a clip ---
  let mix: Mix | undefined;
  const startMix = () => {
    const [context] = speakers.keys();
    const into = (context as AudioContext | undefined) ?? new AudioContext();
    const own = speaker(into).volume;
    const made = mixIn(into, (node) => connect.call(node, own));
    for (const { volume } of speakers.values()) made.add(volume);
    for (const el of playing) made.addMedia(el);
    return made;
  };

  return {
    hold(on) {
      if (on === held) return;
      held = on;
      if (on) {
        for (const [context, s] of speakers) stop(context as AudioContext, s);
        for (const el of [
          ...playing,
          ...document.querySelectorAll<HTMLMediaElement>("audio, video"),
        ])
          if (!el.paused) {
            pause.call(el);
            waiting.set(el, []);
          }
        return;
      }
      for (const [context, s] of speakers) {
        const { resumed } = s;
        s.resumed = [];
        if (s.goesOn)
          void resume.call(context as AudioContext).then(() => {
            for (const done of resumed) done();
          });
      }
      for (const [el, asked] of waiting)
        void play.call(el).then(
          () => {
            playing.add(el);
            for (const done of asked) done();
          },
          (error: unknown) => console.warn("[daichi] a sound didn't go on", error),
        );
      waiting.clear();
    },
    silence() {
      silent = true;
      for (const { volume } of speakers.values()) volume.gain.value = 0;
      for (const el of playing) el.muted = true;
    },
    onPlay(run) {
      hears.push(run);
    },
    stream() {
      const plays = playing.size > 0 || [...speakers.keys()].some((c) => c.state === "running");
      if (!mix && plays) mix = startMix();
      return mix?.stream;
    },
  };
}

interface Mix {
  stream: MediaStream;
  add(node: AudioNode): void;
  addMedia(el: HTMLMediaElement): void;
}

/** Everything the page plays, together in one stream of `context`. */
function mixIn(context: AudioContext, toSpeakers: (node: AudioNode) => void): Mix {
  const out = context.createMediaStreamDestination();
  const fed = new WeakSet<HTMLMediaElement>();
  return {
    stream: out.stream,
    add(node) {
      if (node.context === context) {
        node.connect(out);
        return;
      }
      const other = (node.context as AudioContext).createMediaStreamDestination();
      node.connect(other);
      context.createMediaStreamSource(other.stream).connect(out);
    },
    addMedia(el) {
      // One from another site would go silent for the player too.
      if (fed.has(el) || !isOwn(el)) return;
      fed.add(el);
      toSpeakers(context.createMediaElementSource(el));
    },
  };
}

function isOwn(el: HTMLMediaElement): boolean {
  if (el.crossOrigin !== null) return true;
  const { protocol, origin } = new URL(el.currentSrc || el.src, location.href);
  return protocol === "blob:" || protocol === "data:" || origin === location.origin;
}
