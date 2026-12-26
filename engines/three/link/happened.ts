/**
 * The sounds a Three.js game plays through Three itself, noted for takes and for what a Scenario
 * waits for (`daichi.happened("sound:jump")`). The kit notes the rest.
 */
import { happened } from "@daichi/kit/take";
import { Audio } from "three";

export function noteSounds(): void {
  const { play } = Audio.prototype;
  Audio.prototype.play = function (delay) {
    // Three's sounds have a name when the game gave them one.
    happened.note(`sound:${this.name || "?"}`);
    return play.call(this, delay);
  };
}
