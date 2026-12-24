import { type Kit, type Running, ship } from "../shared/harbour";

export const name = "A tall tower";
export const description = "The last ship, nearly full: the crane is quick and the ship rocks.";
export const inputs = {
  loaded: { type: "number", label: "Pieces aboard", default: 8 },
  hearts: { type: "number", label: "Hearts left", default: 2 },
  crooked: { type: "number", label: "How crooked (m)", default: 0.08 },
};

interface Inputs {
  loaded: number;
  hearts: number;
  crooked: number;
}

export async function run({ game }: Running, daichi: Kit, { loaded, hearts, crooked }: Inputs) {
  daichi.step("start", `Queen Bee · ${loaded} pieces aboard`);
  await ship(game, daichi, { ship: 2, loaded, hearts, crooked, score: loaded * 130 });
}

export const events = {
  drop: {
    name: "Let go now",
    run: ({ game }: Running) => {
      game.drop();
      return "Let go";
    },
  },
  "fall-in": {
    name: "A piece falls in",
    run: ({ game }: Running) => {
      game.dropBeside();
      return `Hearts left: ${Math.max(0, game.hearts - 1)}`;
    },
  },
};
