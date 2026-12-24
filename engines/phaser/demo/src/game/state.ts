/** What a run carries from wave to wave, and the ways to start the arena at any moment. */

export type EnemyKind = "boarlet" | "pangolin";

export interface RunState {
  wave: number;
  coins: number;
  hearts: number;
  /** Sharp Fork level (damage). */
  fork: number;
  /** Tough Boots level (extra hearts). */
  boots: number;
}

export interface StartOptions {
  wave?: number;
  coins?: number;
  /** Hearts left (default: full). */
  hearts?: number;
  fork?: number;
  boots?: number;
  /** Boss health share 0..1 when this wave is the boss wave. */
  bossHp?: number;
  /** Open the shop at once (between waves) instead of starting the wave. */
  shop?: boolean;
  /** Critters already in the arena (and no others arrive). */
  enemies?: { kind: EnemyKind; x: number; hp?: number }[];
  /** Where the Cowgirl stands. */
  heroX?: number;
  /** The next swing is a critical hit (a lucky horseshoe). */
  luckyHit?: boolean;
  /** The boss starts her ground slam right away. */
  bossSlamNow?: boolean;
}

export const ARENA = {
  left: 70,
  right: 1930,
  ground: 600,
  width: 2000,
};

export const BOARLET_FIRST_SIDE = 1;
