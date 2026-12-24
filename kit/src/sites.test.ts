import { beforeEach, expect, it, vi } from "vitest";

vi.mock("./files", () => ({ loaderFolders: ["/src/content-loader/"] }));

const { gameFrame, madeBy, madeHere } = await import("./sites");

const HOST = "http://localhost:5173";
vi.stubGlobal("location", new URL(HOST));
const calls = (...urls: string[]) =>
  ["Error", ...urls.map((url) => `    at made (${HOST}${url}:3:5)`)].join("\n");
const file = (stack: string, direct = false) =>
  gameFrame(stack, direct)?.url.slice(HOST.length + 1);

it("finds the game's line behind the engine's and the loader's", () => {
  const engine = "/node_modules/.vite/deps/engine.js?v=1";
  expect(file(calls(engine, "/src/Level.ts?t=2", "/src/main.ts"))).toBe("src/Level.ts");
  expect(file(calls("/src/content-loader/characters.ts", "/src/Level.ts"))).toBe("src/Level.ts");
  expect(file(calls(engine, "/.daichi/local/kit/kit/sites.ts"))).toBeUndefined();
  expect(file(calls("/src/content-loader/characters.ts", "/?scenario=boss"))).toBeUndefined();
  const small = `    at made (${HOST}/lib/engine.js:1:78122)`;
  expect(file(`Error\n${small}\n${calls("/src/Level.ts")}`)).toBe("src/Level.ts");
  const elsewhere = "    at made (https://cdn.test/engine.js:1:9)";
  expect(file(`Error\n${elsewhere}\n${calls("/src/Level.ts")}`)).toBe("src/Level.ts");
});

it("takes a line only from the game itself when asked to", () => {
  const library = "/node_modules/.vite/deps/ui.js";
  expect(file(calls(library, "/src/Level.ts"), true)).toBeUndefined();
  expect(file(calls("/src/content-loader/characters.ts", "/src/Level.ts"), true)).toBe(
    "src/Level.ts",
  );
});

/** This file is the game here: the lines that make things below are looked for in it. */
const lineOf = (thing: object) => Number(madeBy(thing)?.split(":").at(-2));
let line = 0;
/** The line it is called in. */
const here = () => {
  line = Number(/sites\.test\.ts:(\d+)/.exec(new Error().stack?.split("\n")[2] ?? "")?.[1]);
  return line;
};
beforeEach(() => vi.stubGlobal("fetch", () => Promise.reject(new Error("no server"))));

/** An engine whose base class says where each thing is made. */
class Shown {
  constructor() {
    const makers = [];
    for (let c: object | null = new.target; c !== Function.prototype; c = Object.getPrototypeOf(c))
      if (c) makers.push(c);
    madeHere(this, makers);
  }
}
class Sprite extends Shown {}
class Hero extends Sprite {
  readonly hat: Sprite;
  constructor() {
    super();
    this.hat = new Sprite();
  }
}

it("names the line that called the constructor, not one inside it", () => {
  const plain = [here(), new Sprite()] as const;
  expect(lineOf(plain[1])).toBe(plain[0]);
  const own = [here(), new Hero()] as const;
  expect(lineOf(own[1])).toBe(own[0]);
  // A part the game's own class makes is made there.
  expect(lineOf(own[1].hat)).toBeLessThan(own[0]);
});
