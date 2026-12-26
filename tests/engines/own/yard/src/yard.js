/** Yard: walk with the arrow keys and pick up the coins that fall. */
import { Stage } from "../paper/stage.js";
import tuning from "./yard.tuning.json" with { type: "json" };

const numbers = tuning.values;
const STEER = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

new Stage((stage) => {
  let score = 0;
  let next = numbers.coin.every;
  let raining = true;
  let fallen = 0;
  let coins = [];
  const hero = stage.add("Hero", { x: 240, y: 200, w: 28, h: 36, color: "#f2c14e" });
  stage.add("Fence", { x: 240, y: 30, w: 440, h: 12, color: "#8a5a3c" });

  const coin = (x, y) => coins.push(stage.add("Coin", { x, y, w: 16, h: 16, color: "#ffe45e" }));
  const give = (n) => {
    score += n;
  };

  Object.assign(stage.answers, {
    state: () => ({ score, coins: coins.length }),
    numbers: () => numbers,
    tune: (values) => void Object.assign(numbers, values),
    /** The yard with one coin that lies still, `score` coins in the pocket. */
    quiet: (pocket) => {
      raining = false;
      for (const old of stage.things.filter((t) => t.name === "Coin")) stage.remove(old);
      Object.assign(hero, { x: 240, y: 200 });
      score = pocket;
      coin(320, 200);
    },
    give: (n) => {
      if (n <= 0) throw new Error("nobody can have fewer coins");
      give(n);
      return score;
    },
  });

  return (seconds) => {
    for (const key of stage.keys) {
      const [x, y] = STEER[key] ?? [0, 0];
      hero.x += x * numbers.hero.speed * seconds;
      hero.y += y * numbers.hero.speed * seconds;
    }
    next -= seconds;
    if (raining && next <= 0) {
      next = numbers.coin.every;
      coin(40 + ((fallen++ * 170) % 400), 40);
    }
    for (const c of coins) {
      if (raining) c.y += numbers.coin.fall * seconds;
      const met = Math.abs(c.x - hero.x) < 22 && Math.abs(c.y - hero.y) < 26;
      if (met) give(1);
      if (met || c.y > 280) stage.remove(c);
    }
    coins = coins.filter((c) => stage.things.includes(c));
  };
});
