/**
 * Joins a Babylon.js game to Daichi: put in the page before the game's own code, never part of its
 * build. The first frame the game draws tells which engine and scenes are the game's (`drawing.ts`);
 * from then on `hooks.ts` says where everything is.
 */
import { join, noteSoundFiles } from "@daichi/kit";
import { followDrawing } from "./drawing";
import { hooks } from "./hooks";
import { version } from "./library";
import { noteLines } from "./things";

const daichi = join({ id: "babylon", version: version ?? "" });

noteSoundFiles();
followDrawing(noteLines, () => daichi.ready(hooks));
