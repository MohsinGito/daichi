// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * This game's sound: what plays for each event, from `audio/events.json` (clips, volume, pitch,
 * cooldown) and `audio/buses.json` (volume groups that duck each other), in a folder named `audio`
 * anywhere in the game's source. A clip is a path in the folder the game is served from.
 *
 * ```ts
 * import { sound } from "./content-loader/sound";
 * sound.play("coin");              // a clip of the event, picked at random; returns what stops it
 * sound.playMusic("forest");       // fades over from the track that plays
 * sound.volume("music", 0.5);      // a settings slider; "master" is everything
 * ```
 *
 * Feel files name these events in their `sound` layers once the game's content plays them here:
 * Phaser `content.sounds((id) => sound.play(id))`, Three.js `content.attach({ …, sound: (id) =>
 * sound.play(id) })`. In a Phaser game `sound.connect(this.sound.destination)` sends it all through
 * Phaser's sound too, so its volume, mute and pause count here.
 */
import { SoundEvents } from "./core/audio";
import { built, byName, keepCurrent, warner } from "./core/dev";
import type { Json, JsonObject } from "./core/json";
import { SoundPlayer } from "./core/sound";

const files = import.meta.glob<Json>(
  [
    "/**/audio/{events,buses}.json",
    "!**/node_modules/**",
    "!**/dist/**",
    "!**/public/**",
    "!**/docs/**",
    "!**/.daichi/**",
  ],
  { eager: true, import: "default" },
);
const table = (name: string) => (byName(files)[name] ?? {}) as Record<string, JsonObject>;

export const sound = new SoundPlayer(
  new SoundEvents(
    () => table("events"),
    () => table("buses"),
  ),
  {
    url: (clip) => import.meta.env.BASE_URL + clip.replace(/^\//, ""),
    warn: warner("sound"),
    played: (id) => built({ kind: "sound", id, object: sound }),
  },
);

keepCurrent(files, () => sound.refresh());
built({ kind: "part", id: "sound", object: sound });
