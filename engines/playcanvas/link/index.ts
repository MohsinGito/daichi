/**
 * Joins a PlayCanvas game to Daichi: put in the page before the game's own code, never part of its
 * build. The engine says itself when an app starts (`library.ts`); from its first frame on
 * `hooks.ts` says where everything is.
 */
import { join, noteSoundFiles } from "@daichi/kit";
import { followApps, now } from "./apps";
import { hooks } from "./hooks";
import { version } from "./library";
import { noteLines } from "./things";

const daichi = join({ id: "playcanvas", version: version ?? "" });

noteSoundFiles();
followApps(noteLines, () => daichi.ready(now() ? hooks : {}));
