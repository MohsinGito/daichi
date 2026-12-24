import {
  AppBase,
  AppOptions,
  AudioHandler,
  AudioListenerComponentSystem,
  ButtonComponentSystem,
  CameraComponentSystem,
  CollisionComponentSystem,
  createGraphicsDevice,
  ElementComponentSystem,
  ElementInput,
  FILLMODE_FILL_WINDOW,
  Keyboard,
  LightComponentSystem,
  Mouse,
  ParticleSystemComponentSystem,
  RESOLUTION_AUTO,
  RenderComponentSystem,
  RigidBodyComponentSystem,
  ScreenComponentSystem,
  ScriptComponentSystem,
  SoundComponentSystem,
  SoundManager,
  TextureHandler,
  TouchDevice,
  WasmModule,
} from "playcanvas";
import { loadAssets } from "./assets";
import { Game } from "./game";

// Physics is Ammo, a WebAssembly module: it has to be there before the app is made.
WasmModule.setConfig("Ammo", {
  glueUrl: "./ammo/ammo.wasm.js",
  wasmUrl: "./ammo/ammo.wasm.wasm",
});
await new Promise<void>((resolve) => {
  WasmModule.getInstance("Ammo", () => resolve());
});

const canvas = document.getElementById("application-canvas") as HTMLCanvasElement;
const device = await createGraphicsDevice(canvas, { deviceTypes: ["webgl2"], antialias: true });
device.maxPixelRatio = Math.min(devicePixelRatio, 2);

const options = new AppOptions();
options.graphicsDevice = device;
options.keyboard = new Keyboard(window);
options.mouse = new Mouse(canvas);
options.touch = new TouchDevice(canvas);
options.elementInput = new ElementInput(canvas);
options.soundManager = new SoundManager();
options.componentSystems = [
  AudioListenerComponentSystem,
  ButtonComponentSystem,
  CameraComponentSystem,
  CollisionComponentSystem,
  ElementComponentSystem,
  LightComponentSystem,
  ParticleSystemComponentSystem,
  RenderComponentSystem,
  RigidBodyComponentSystem,
  ScreenComponentSystem,
  ScriptComponentSystem,
  SoundComponentSystem,
];
options.resourceHandlers = [AudioHandler, TextureHandler];

const app = new AppBase(canvas);
app.init(options);
app.setCanvasFillMode(FILLMODE_FILL_WINDOW);
app.setCanvasResolution(RESOLUTION_AUTO);
const resize = () => app.resizeCanvas();
addEventListener("resize", resize);
app.on("destroy", () => removeEventListener("resize", resize));

const assets = await loadAssets(app);
app.start();
const game = new Game(app, assets);

// Daichi's Scenarios and Actions reach the game here.
if (import.meta.env.DEV) Object.assign(window, { game });
