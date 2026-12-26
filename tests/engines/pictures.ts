/** Pictures of the real app with each game in it, and how much two of them differ. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { App } from "./app.ts";
import type { Page } from "./chrome.ts";
import type { Game } from "./game.ts";
import { sleep, until } from "./wait.ts";

export async function pictures(game: Game, app: App, to: string): Promise<string[]> {
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const [name, { at, session, pause, click }] of Object.entries(game.test.pictures)) {
    await app.go(at);
    if (session) {
      await app.joined(session);
      if (pause) await game.daichi.send(session, { type: "pause" });
      // Daichi's own stage has no game to pause.
      if (pause || at.includes("scenario:"))
        await until(() => game.status(session)?.paused, 15_000);
    }
    if (click) await app.click(click);
    // Off the game, so nothing under the pointer lights up.
    await app.page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
    await sleep(1500);
    writeFileSync(join(to, `${name}.png`), await app.page.png());
    names.push(name);
  }
  return names;
}

/** The share of pixels that differ clearly between two pictures, in percent; `NaN` if the sizes do. */
export async function differ(page: Page, a: string, b: string): Promise<number> {
  const url = (file: string) => `data:image/png;base64,${readFileSync(file).toString("base64")}`;
  return page.eval(`(async () => {
    const pixels = async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = new OffscreenCanvas(image.width, image.height);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, image.width, image.height);
    };
    const [a, b] = [await pixels("${url(a)}"), await pixels("${url(b)}")];
    if (a.width !== b.width || a.height !== b.height) return NaN;
    let n = 0;
    for (let i = 0; i < a.data.length; i += 4)
      if ([0, 1, 2].some((k) => Math.abs(a.data[i + k] - b.data[i + k]) > 24)) n++;
    return Math.round((1e4 * n) / (a.width * a.height)) / 100;
  })()`);
}
