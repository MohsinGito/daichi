export const name = "Three lives";
export const inputs = {
  lives: { type: "number", label: "Lives", default: 3 },
};

export function run({ game }, _, { lives }) {
  game.lives = lives;
  game.hero.x = 60;
}
