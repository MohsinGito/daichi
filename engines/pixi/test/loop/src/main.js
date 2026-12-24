// Plain JavaScript, no `Application`: a renderer, a stage and a loop of the game's own.
import {
  Assets,
  autoDetectRenderer,
  Container,
  Graphics,
  RenderLayer,
  Sprite,
  Text,
} from "pixi.js";

const renderer = await autoDetectRenderer({
  width: 640,
  height: 360,
  background: 0x223344,
  preference: "webgl",
});
document.body.append(renderer.canvas);
renderer.canvas.style.width = `${Math.min(innerWidth, (innerHeight * 640) / 360)}px`;

const ball = await Assets.load("ball.png");
const stage = new Container();
const world = new Container({ label: "World", scale: 1.25 });

const back = new Sprite({ label: "Back", texture: ball, x: 100, y: 100, scale: 3 });
const front = new Sprite({ label: "Front", texture: ball, x: 120, y: 110, scale: 3 });
const hole = new Graphics().circle(50, 50, 40).fill("white");
const pane = new Graphics({ label: "Pane", x: 280, y: 60 }).rect(0, 0, 100, 100).fill(0x00ff88);
pane.addChild(hole);
pane.mask = hole;
const hero = new Sprite({ label: "Hero", texture: ball, x: 60, y: 200 });
world.addChild(back, front, pane, hero);

// Drawn over the one in front, though it comes first.
const above = new RenderLayer();
above.attach(back);
const lives = new Text({ text: "Lives 3", style: { fill: "white", fontSize: 24 }, x: 10, y: 10 });
stage.addChild(world, above, lives);

const game = { lives: 3, time: 0, hero, renderer, over: false };
let right = false;
addEventListener("keydown", (e) => {
  right ||= e.key === "ArrowRight";
});
addEventListener("keyup", () => {
  right = false;
});

let last = performance.now();
function frame(now) {
  if (game.over) return;
  requestAnimationFrame(frame);
  const ms = Math.min(100, now - last);
  last = now;
  game.time += ms;
  if (right) hero.x += ms * 0.1;
  lives.text = `Lives ${game.lives}`;
  renderer.render(stage);
}
requestAnimationFrame(frame);

globalThis.game = game;
