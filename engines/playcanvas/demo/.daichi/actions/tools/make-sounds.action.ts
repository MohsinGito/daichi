import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const name = "Make the sounds";
export const description = "Writes public/sounds/*.wav again from the notes in this file.";
export const needsGame = false;

const RATE = 22050;
type Wave = (t: number) => number;

/** A note that rings out: `at` and `lasts` in seconds, `bright` is how much of its overtones it has. */
const note =
  (hz: number, at: number, lasts: number, { slide = 0, bright = 0.3, loud = 1 } = {}): Wave =>
  (t) => {
    const s = t - at;
    if (s < 0 || s > lasts) return 0;
    const turn = 2 * Math.PI * (hz * s + (slide * s * s) / 2);
    const fade = Math.min(1, s * 300) * (1 - s / lasts) ** 2.2;
    return (
      loud *
      fade *
      (Math.sin(turn) + bright * Math.sin(2 * turn) + bright ** 2 * Math.sin(3 * turn))
    );
  };

/** Noise, the same every time, that swells and fades; `soft` near 1 takes its sharpness away. */
const hiss = (at: number, lasts: number, { soft = 0, swell = 0.01, loud = 1 } = {}): Wave => {
  let seed = 7;
  let last = 0;
  return (t) => {
    const s = t - at;
    if (s < 0 || s > lasts) return 0;
    seed = (seed * 16807) % 2147483647;
    last = last * soft + (seed / 1073741823.5 - 1) * (1 - soft);
    const shape = Math.min(1, s / swell) * (1 - s / lasts) ** 2;
    return (loud * shape * last) / (1 - soft) ** 0.5;
  };
};

/** A ship's horn: two low reeds that hold and let go. */
const reed =
  (hz: number, at: number, lasts: number): Wave =>
  (t) => {
    const s = t - at;
    if (s < 0 || s > lasts) return 0;
    const shape = Math.min(1, s * 14) * Math.min(1, (lasts - s) * 7);
    let sum = 0;
    for (let n = 1; n < 9; n++) sum += Math.sin(2 * Math.PI * hz * n * s) / n;
    return 0.42 * shape * sum;
  };

const SOUNDS: Record<string, { lasts: number; waves: Wave[] }> = {
  tap: { lasts: 0.09, waves: [note(660, 0, 0.09, { slide: 2600 })] },
  drop: {
    lasts: 0.3,
    waves: [
      hiss(0, 0.3, { soft: 0.7, swell: 0.09, loud: 0.8 }),
      note(520, 0, 0.2, { slide: -1400, loud: 0.3 }),
    ],
  },
  land: {
    lasts: 0.34,
    waves: [
      note(148, 0, 0.3, { slide: -230, bright: 0.5, loud: 1.5 }),
      note(311, 0, 0.1, { bright: 0.6, loud: 0.7 }),
      hiss(0, 0.09, { soft: 0.55 }),
    ],
  },
  perfect: {
    lasts: 0.75,
    waves: [
      note(1047, 0, 0.35),
      note(1319, 0.07, 0.4),
      note(1568, 0.14, 0.6),
      note(3136, 0.14, 0.35, { loud: 0.25 }),
    ],
  },
  splash: {
    lasts: 0.9,
    waves: [
      hiss(0, 0.55, { soft: 0.45, loud: 1.3 }),
      hiss(0.12, 0.78, { soft: 0.8, swell: 0.12, loud: 1.1 }),
      note(210, 0, 0.3, { slide: -420 }),
      note(500, 0.3, 0.1, { slide: 2600, loud: 0.3 }),
      note(620, 0.44, 0.09, { slide: 3000, loud: 0.22 }),
    ],
  },
  horn: {
    lasts: 1.5,
    waves: [reed(116.5, 0, 0.38), reed(146.8, 0, 0.38), reed(116.5, 0.5, 1), reed(146.8, 0.5, 1)],
  },
  win: {
    lasts: 1.35,
    waves: [
      ...[587, 740, 880, 1175].map((hz, i) => note(hz, i * 0.13, i === 3 ? 0.9 : 0.4)),
      ...[587, 740, 880].map((hz) => note(hz, 0.52, 0.8, { loud: 0.45 })),
    ],
  },
  lose: {
    lasts: 1.1,
    waves: [
      note(440, 0, 0.4),
      note(392, 0.2, 0.4),
      note(349, 0.4, 0.4),
      note(277, 0.6, 0.5, { slide: -60 }),
    ],
  },
};

/** One channel, 16 bits, as loud as it goes. */
function wav(lasts: number, waves: Wave[]): Buffer {
  const count = Math.round(RATE * lasts);
  const at = Array.from({ length: count }, (_, i) =>
    waves.reduce((sum, wave) => sum + wave(i / RATE), 0),
  );
  const loudest = Math.max(...at.map(Math.abs));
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
  for (const [i, value] of at.entries())
    file.writeInt16LE(Math.round((value / loudest) * 29000), 44 + i * 2);
  return file;
}

export function run(_inputs: unknown, { root }: { root: string }) {
  const folder = join(root, "public", "sounds");
  mkdirSync(folder, { recursive: true });
  for (const [id, { lasts, waves }] of Object.entries(SOUNDS))
    writeFileSync(join(folder, `${id}.wav`), wav(lasts, waves));
  return `${Object.keys(SOUNDS).length} sounds written`;
}
