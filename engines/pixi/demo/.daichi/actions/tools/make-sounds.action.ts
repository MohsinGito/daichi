import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const name = "Make the sounds";
export const description = "Writes public/sounds/*.wav again from the notes in this file.";
export const needsGame = false;

const RATE = 16000;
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

/** The tune: notes in half tones from A, each an eighth, `.` is a rest; and the bass under it. */
const TUNE = "0.37..7.3.0..... 5.8c..c.8.5..... 3.7a..a.7.3..... 2.5a..7.2.b.7...";
const BASS = [-24, -19, -21, -17];
const EIGHTH = 0.22;
const hum = (half: number) => 440 * 2 ** (half / 12);
const night: Wave[] = [...TUNE.replaceAll(" ", "")].flatMap((c, i) =>
  c === "." ? [] : [note(hum(Number.parseInt(c, 16)) / 2, i * EIGHTH, 0.9)],
);
BASS.forEach((half, bar) => {
  for (const beat of [0, 6, 10]) night.push(note(hum(half), (bar * 16 + beat) * EIGHTH, 0.8));
});

const SOUNDS: Record<string, { lasts: number; waves: Wave[] }> = {
  glowcap: { lasts: 0.3, waves: [note(784, 0, 0.14), note(1175, 0.06, 0.24)] },
  heart: { lasts: 0.6, waves: [note(523, 0, 0.3), note(659, 0.1, 0.3), note(880, 0.2, 0.4)] },
  jump: { lasts: 0.25, waves: [note(240, 0, 0.25, 1100)] },
  stomp: { lasts: 0.45, waves: [note(95, 0, 0.45, -120), hiss(0.25)] },
  crunch: { lasts: 0.25, waves: [note(330, 0, 0.12, -900), hiss(0.18)] },
  bump: { lasts: 0.4, waves: [note(210, 0, 0.4, -380), hiss(0.12)] },
  start: { lasts: 0.5, waves: [note(330, 0, 0.3), note(494, 0.12, 0.38)] },
  home: {
    lasts: 1.6,
    waves: [note(440, 0, 0.5), note(554, 0.16, 0.5), note(659, 0.32, 0.5), note(880, 0.48, 1.1)],
  },
  tired: { lasts: 1.1, waves: [note(330, 0, 0.5), note(262, 0.25, 0.5), note(196, 0.5, 0.6)] },
  night: { lasts: 64 * EIGHTH, waves: night },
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
