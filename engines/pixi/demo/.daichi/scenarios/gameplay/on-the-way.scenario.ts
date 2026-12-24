import { type Kit, type Running, run as start } from "../shared/woods";

export const name = "On the way";
export const description = "Anywhere on the way, with the hearts and glowcaps you say.";
export const inputs = {
  way: { type: "number", label: "How far (%)", default: 50 },
  hearts: { type: "number", label: "Hearts", default: 2 },
  caps: { type: "number", label: "Glowcaps", default: 48 },
};

interface Inputs {
  way: number;
  hearts: number;
  caps: number;
}

export async function run({ game }: Running, daichi: Kit, { way, hearts, caps }: Inputs) {
  daichi.step("start", `Run · ${way}% of the way`);
  await start(game, daichi, { way: way / 100, hearts, caps });
}

export const events = {
  "next-beetle": {
    name: "Bump into the next beetle",
    run: ({ game }: Running) => {
      game.meet("beetle");
      return `Hearts left: ${game.run.hearts}`;
    },
  },
  "next-cap": {
    name: "Take the next glowcap",
    run: ({ game }: Running) => {
      game.meet("glowcap");
      return `Glowcaps: ${game.run.caps}`;
    },
  },
};
