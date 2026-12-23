/**
 * The lagoon: what floats where, in metres (x to the right, z towards the player). The content
 * loader for Three.js has no scene files, so the place is laid out here, from actors.
 */

/** Half the lagoon's size: the buoys mark this edge and the skiff stays inside it. */
export const HALF = { x: 14, z: 9 };
export const START = { x: 0, z: 6.6, heading: 0 };

export interface Island {
  x: number;
  z: number;
  size: number;
  /** Degrees. */
  turn: number;
}

export const ISLANDS: Island[] = [
  { x: -9, z: -4.6, size: 1.15, turn: 20 },
  { x: -2.6, z: -1.2, size: 0.9, turn: 150 },
  { x: 5.4, z: -5, size: 1.2, turn: 250 },
  { x: 10.4, z: 2.6, size: 0.95, turn: 80 },
  { x: -8, z: 4.6, size: 0.85, turn: 310 },
  { x: 4.2, z: 2.2, size: 0.7, turn: 200 },
];

/** How far an island of size 1 keeps the skiff from its middle. */
export const SHORE = 2.3;

export const CRYSTALS = [
  { x: -12.6, z: -7.4 },
  { x: -5.2, z: -7.2 },
  { x: -11.8, z: 0.4 },
  { x: -5.8, z: 1.4 },
  { x: -11.8, z: 7 },
  { x: -3.8, z: 5.2 },
  { x: 0.4, z: -4.6 },
  { x: 1.4, z: 0.6 },
  { x: 9.6, z: -7 },
  { x: 7.4, z: -1 },
  { x: 7, z: 5.6 },
  { x: 12.6, z: 6.8 },
];

/** A drone flies this oval for ever, starting `start` turns round it. */
export interface Patrol {
  x: number;
  z: number;
  rx: number;
  rz: number;
  start: number;
  /** 1 or -1: which way round. */
  way: number;
}

export const PATROLS: Patrol[] = [
  { x: -2.6, z: -1.2, rx: 3.9, rz: 3.4, start: 0.1, way: 1 },
  { x: 5.4, z: -5, rx: 4.6, rz: 3.2, start: 0.6, way: -1 },
  { x: -10, z: 0.6, rx: 2.4, rz: 6.6, start: 0.3, way: 1 },
  { x: 7.6, z: 2.6, rx: 5.2, rz: 4.2, start: 0.9, way: 1 },
];
