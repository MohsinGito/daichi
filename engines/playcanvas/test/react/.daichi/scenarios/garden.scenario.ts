interface Running {
  game: {
    bee: { entity: { setLocalPosition(x: number, y: number, z: number): void } };
    setFlowers(count: number): void;
  };
}

interface Kit {
  until(check: () => unknown, what?: string): Promise<unknown>;
}

export const name = "The garden";
export const quickJump = true;
export const inputs = {
  flowers: { type: "number", label: "Flowers", default: 3 },
};

export async function run({ game }: Running, daichi: Kit, { flowers }: { flowers: number }) {
  game.setFlowers(flowers);
  await daichi.until(() => game.bee, "the bee to wake up");
  game.bee.entity.setLocalPosition(-3, 1.8, 0.5);
}
