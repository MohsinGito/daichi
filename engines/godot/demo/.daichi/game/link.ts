// This game's live numbers. Paths are from the root of the running game.
import { watch } from "@daichi/kit";
import { count, value } from "../local/kit/engine/link/index";

watch({
  Score: () => value("Main:score"),
  "Seconds played": () => Math.floor(Number(value("Main:seconds"))),
  Creeps: () => count("creeps"),
});
