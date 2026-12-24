/**
 * Which sound files a game plays through Web Audio, whatever library does it for its engine: the
 * file's bytes are followed from the server to the speaker. Noted by the file's name, as an
 * `<audio>` is: `daichi.happened("sound:jump")` for `/sfx/jump.ogg`.
 */
import { happened } from "./take";

/** Notes a sound by its file: `jump` for `/sfx/jump.ogg?v=2`. */
export function noteFile(address: string): void {
  const [name] = /[^/]+(?=\.\w+$)/.exec(address.replace(/[?#].*/, "")) ?? ["?"];
  happened.note(`sound:${name}`);
}

/** Notes every sound file the game plays from here on. For an engine without sounds of its own. */
export function noteSoundFiles(): void {
  /** The file that bytes, and the sound made of them, are from. */
  const files = new WeakMap<object, string>();
  const from = (made: object, address: string | undefined) => {
    if (address) files.set(made, address);
  };

  const { arrayBuffer } = Response.prototype;
  Response.prototype.arrayBuffer = async function () {
    const bytes = await arrayBuffer.call(this);
    from(bytes, this.url);
    return bytes;
  };
  const response = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "response");
  Object.defineProperty(XMLHttpRequest.prototype, "response", {
    ...response,
    get(this: XMLHttpRequest) {
      const got: unknown = response?.get?.call(this);
      if (got instanceof ArrayBuffer) from(got, this.responseURL);
      return got;
    },
  });

  const { decodeAudioData } = BaseAudioContext.prototype;
  BaseAudioContext.prototype.decodeAudioData = function (bytes, done, failed) {
    const file = files.get(bytes);
    const decoded = (sound: AudioBuffer) => {
      from(sound, file);
      done?.(sound);
    };
    const made = decodeAudioData.call(this, bytes, decoded, failed);
    return made.then((sound) => {
      from(sound, file);
      return sound;
    });
  };
  const { start } = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function (...when) {
    const file = this.buffer && files.get(this.buffer);
    if (file) noteFile(file);
    start.apply(this, when);
  };
}
