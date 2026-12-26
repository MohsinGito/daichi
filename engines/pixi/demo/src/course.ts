/**
 * What stands on the way home, to read like a drawing: each letter is one step of the way, the upper
 * row is as high as a jump, the lower one on the ground.
 *
 * `c` glowcap · `h` heart · `L` log · `S` standing stone · `B` beetle · `b` bat
 */
const STEP = 150;

const STRETCHES: [high: string, low: string][] = [
  // Caps to follow, and a first log.
  ["..................c.....", "...c..c..c..c...c.L.c..."],
  ["......c.........c.......", "....c.L.c.....c.S.c...c."],
  // Beetles: a stomp gets them, a jump gets over them.
  ["...........c...........c", "..c..c....cBc....c..cB.."],
  // Bats hang where a jump goes: stay down.
  ["......b......b.....b....", "..c.c.c.c..c.c.c..c.c.c."],
  ["..c........c......b.....", ".cLc..B...cSc...c.c.c..B"],
  ["......h...c.......c.....", "...B......L..B....S...c."],
  // A bat right after a log: a short hop, or a stomp to come down in time.
  ["....c....b......c....b..", "....L..c.c.c....L..c.c.c"],
  ["...c.....c.....c.......c", "...S.....L.....S..B....L"],
  ["......b..c......c...b...", "..c.B.c..S...B..L.c.c.c."],
  // The last stretch: everything, then his own hill.
  ["...c.....h...b...c....c.", "...L..B..S.c.c.c.S..B.L."],
  ["c.c.c...................", ".c.c.c.c.c.c............"],
];

export type Kind = "glowcap" | "heart" | "log" | "stone" | "beetle" | "bat";
const KINDS: Record<string, Kind> = {
  c: "glowcap",
  h: "heart",
  L: "log",
  S: "stone",
  B: "beetle",
  b: "bat",
};

/** One thing on the way: `x` from the start, `y` up from the ground, to its middle. */
export interface Thing {
  kind: Kind;
  x: number;
  y: number;
  /** Taken, stomped or bumped into. */
  gone: boolean;
}

/** How far up the middle of a thing is, on the ground and in the air. */
const LOW: Record<Kind, number> = {
  glowcap: 58,
  heart: 58,
  log: 48,
  stone: 72,
  beetle: 48,
  bat: 48,
};
const HIGH = 268;

export const HOME = STRETCHES.reduce((sum, [, low]) => sum + low.length, 0) * STEP;

/** Every thing on the way, nearest first, for a new run. */
export function course(): Thing[] {
  const things: Thing[] = [];
  let start = 0;
  for (const [high, low] of STRETCHES) {
    for (let i = 0; i < low.length; i++) {
      const x = (start + i) * STEP;
      const [up, down] = [KINDS[high[i] ?? ""], KINDS[low[i] ?? ""]];
      if (down) things.push({ kind: down, x, y: LOW[down], gone: false });
      if (up) things.push({ kind: up, x, y: HIGH, gone: false });
    }
    start += low.length;
  }
  return things;
}
