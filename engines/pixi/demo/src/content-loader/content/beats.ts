// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * A character's moves have beats that ask for a feel file (`moment`) or a sound. Characters don't
 * know what plays those; whoever does says so here once.
 */
export interface PlayedBeat {
  /** The character, or what holds it. */
  at: unknown;
  /** The feel file to play there. */
  moment?: string;
  sound?: string;
}

let play: ((beat: PlayedBeat) => void) | undefined;

/** `fn` plays the moments and sounds of every character's moves. */
export function playBeats(fn: (beat: PlayedBeat) => void): void {
  play = fn;
}

export function beat(b: PlayedBeat): void {
  play?.(b);
}
