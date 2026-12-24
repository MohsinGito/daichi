/** Joins a Paper game: it lives in a worker, so every answer is a promise. */
import { type Hooks, join } from "@daichi/kit";

interface Thing {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  at?: string;
}
export interface Paper {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  ask<T>(what: string, ...args: unknown[]): Promise<T>;
}

const daichi = join({ id: "paper", version: "1" });

addEventListener("paper:error", (e) => {
  const { message, filename, lineno } = (e as CustomEvent<ErrorEvent>).detail;
  daichi.error(message, `${filename}:${lineno}`);
});

/** Calls `use` with each game that starts, and joins it with what `use` adds for this game. */
export function connect(use: (paper: Paper) => Hooks): void {
  addEventListener("paper:start", (e) => {
    const paper = (e as CustomEvent<Paper>).detail;
    const { canvas } = paper;
    const things = () => paper.ask<Thing[]>("things");
    /** Where the picture is on the canvas, which the page stretches it over. */
    const view = () => {
      const k = Math.min(canvas.clientWidth / paper.width, canvas.clientHeight / paper.height);
      const left = (canvas.clientWidth - paper.width * k) / 2;
      return { k, left, top: (canvas.clientHeight - paper.height * k) / 2 };
    };
    daichi.ready({
      canvas: () => canvas,
      picture: () => paper.ask("picture"),
      tree: async () =>
        (await things()).map(({ id, name, at }) => ({
          id,
          name,
          type: "Box",
          ...(at && { source: { code: at } }),
        })),
      rects: async () => {
        const { k, left, top } = view();
        const box = ({ x, y, w, h }: Thing) => ({
          x: left + (x - w / 2) * k,
          y: top + (y - h / 2) * k,
          w: w * k,
          h: h * k,
        });
        return Object.fromEntries((await things()).map((t) => [t.id, box(t)]));
      },
      pick: async (px, py) => {
        const { k, left, top } = view();
        const [x, y] = [(px - left) / k, (py - top) / k];
        const under = (t: Thing) => Math.abs(x - t.x) <= t.w / 2 && Math.abs(y - t.y) <= t.h / 2;
        return (await things()).findLast(under)?.id;
      },
      props: async (id) => {
        const thing = (await things()).find((t) => t.id === id);
        if (!thing) return undefined;
        const place = { row: "Position", group: "Place" };
        const size = { row: "Size", group: "Place", min: 0 };
        return [
          { key: "x", label: "X", value: thing.x, ...place },
          { key: "y", label: "Y", value: thing.y, ...place },
          { key: "w", label: "W", value: thing.w, ...size },
          { key: "h", label: "H", value: thing.h, ...size },
          { key: "color", value: thing.color, kind: "color" },
        ];
      },
      set: (id, key, value) => paper.ask("set", id, key, value),
      pause: (on) => paper.ask("pause", on),
      step: () => paper.ask("step"),
      speed: (times) => paper.ask("speed", times),
      ...use(paper),
    });
  });
}
