import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const name = "Make the sounds";
export const description = "Writes public/sounds/*.wav again from the notes in this file.";
export const needsGame = false;

const RATE = 22050;
type Wave = (t: number) => number;

/** A note that rings out: `at` and `lasts` in seconds. */
const note =
  (hz: number, at: number, lasts: number, slide = 0): Wave =>
  (t) => {
    const s = t - at;
    if (s < 0 || s > lasts) return 0;
    const turn = 2 * Math.PI * (hz * s + (slide * s * s) / 2);
    return (
      Math.min(1, s * 200) * (1 - s / lasts) ** 2 * (Math.sin(turn) + 0.3 * Math.sin(2 * turn))
    );
  };

/** Noise that fades, the same every time. */
const hiss = (lasts: number): Wave => {
  let seed = 7;
  return (t) => {
    seed = (seed * 16807) % 2147483647;
    return t > lasts ? 0 : (seed / 1073741823.5 - 1) * (1 - t / lasts) ** 3;
  };
};

const SOUNDS: Record<string, { lasts: number; waves: Wave[] }> = {
  pickup: { lasts: 0.35, waves: [note(880, 0, 0.18), note(1318, 0.07, 0.28)] },
  crash: { lasts: 0.4, waves: [note(150, 0, 0.4, -250), hiss(0.22)] },
  boost: { lasts: 0.35, waves: [note(220, 0, 0.35, 900), hiss(0.3)] },
  start: { lasts: 0.5, waves: [note(392, 0, 0.3), note(587, 0.12, 0.38)] },
  win: {
    lasts: 1.1,
    waves: [note(523, 0, 0.4), note(659, 0.13, 0.4), note(784, 0.26, 0.4), note(1047, 0.39, 0.7)],
  },
  lose: { lasts: 0.9, waves: [note(392, 0, 0.4), note(311, 0.2, 0.4), note(233, 0.4, 0.5)] },
};

/** One channel, 16 bits. */
function wav(lasts: number, waves: Wave[]): Buffer {
  const count = Math.round(RATE * lasts);
  const file = Buffer.alloc(44 + count * 2);
  file.write("RIFF", 0);
  file.writeUInt32LE(36 + count * 2, 4);
  file.write("WAVEfmt ", 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36);
  file.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) {
    const loud = waves.reduce((sum, wave) => sum + wave(i / RATE), 0) * 0.4;
    file.writeInt16LE(Math.round(Math.max(-1, Math.min(1, loud)) * 32767), 44 + i * 2);
  }
  return file;
}

export function run(_inputs: unknown, { root }: { root: string }) {
  const folder = join(root, "public", "sounds");
  mkdirSync(folder, { recursive: true });
  for (const [id, { lasts, waves }] of Object.entries(SOUNDS))
    writeFileSync(join(folder, `${id}.wav`), wav(lasts, waves));
  return `${Object.keys(SOUNDS).length} sounds written`;
}
