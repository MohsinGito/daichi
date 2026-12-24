import { Application, Assets } from "pixi.js";
import { Yard } from "./yard";

const app = new Application();
await app.init({ background: "#203040", width: 640, height: 360 });
document.body.append(app.canvas);
const { width, height } = app.canvas;
const fit = Math.min(window.innerWidth / width, window.innerHeight / height);
app.canvas.style.width = `${width * fit}px`;

const yard = new Yard(await Assets.load("ball.png"));
app.stage.addChild(yard);
app.ticker.add((ticker) => yard.update(ticker.deltaMS));

Object.assign(globalThis, { app, game: yard });
