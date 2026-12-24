/**
 * Joins a PixiJS game to Daichi: put in the page before the game's own code, never part of its
 * build. `game.ts` finds what draws the game; from then on `hooks.ts` says where everything is.
 */
import { join, noteSoundFiles } from "@daichi/kit";
import { followGame } from "./game";
import { hooks } from "./hooks";
import { noteLines } from "./lines";
import { version, withPixi } from "./pixi";

const daichi = join({ id: "pixi", version });

// PixiJS has no sound: @pixi/sound, Howler and whatever else a game takes play files.
noteSoundFiles();
withPixi(({ Container }) => {
  if (Container) noteLines(Container);
});

followGame((now) => daichi.ready(now ? hooks(now) : {}));
