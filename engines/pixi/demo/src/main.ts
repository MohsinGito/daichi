import { Application } from "pixi.js";
import { characters } from "./content-loader/characters";
import { Game } from "./game";
import { loadArt } from "./view/art";

const app = new Application();
await app.init({
  resizeTo: window,
  background: "#14183a",
  antialias: true,
  // More than two dots per pixel costs a phone a lot and shows nothing.
  resolution: Math.min(2, window.devicePixelRatio),
  autoDensity: true,
});
document.body.append(app.canvas);
await Promise.all([loadArt(), characters.load(["pangolin"])]);

const game = new Game();
app.stage.addChild(game);

/** What a phone's notch and its home bar cover (`index.html` has them as `--top` and so on). */
function covered(name: string): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}
const fit = () => {
  const { width, height } = app.screen;
  app.stage.hitArea = app.screen;
  game.fit(width, height, {
    top: covered("--top"),
    side: Math.max(covered("--left"), covered("--right")),
    bottom: covered("--bottom"),
  });
};
app.renderer.on("resize", fit);
fit();

app.stage.eventMode = "static";
app.stage.on("pointerdown", () => game.press());
app.stage.on("pointerup", () => game.letGo());
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.code === "Space" || e.code === "ArrowUp") game.press();
  if (e.code === "KeyX" || e.code === "ArrowDown") game.stomp();
  if (e.code === "Escape") game.title();
});
window.addEventListener("keyup", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp") game.letGo();
});

app.ticker.add((ticker) => game.update(ticker.deltaMS / 1000));

// Only while developing: Daichi's Scenarios and Actions get the game from here.
if (import.meta.env.DEV) Object.assign(window, { app, game, __daichiState: () => game.state() });
