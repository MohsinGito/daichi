import {
  AppBase,
  AppOptions,
  AudioHandler,
  ButtonComponentSystem,
  CameraComponentSystem,
  createGraphicsDevice,
  ElementComponentSystem,
  ElementInput,
  FILLMODE_FILL_WINDOW,
  LightComponentSystem,
  Mouse,
  ParticleSystemComponentSystem,
  RESOLUTION_AUTO,
  RenderComponentSystem,
  ScreenComponentSystem,
  ScriptComponentSystem,
  SoundComponentSystem,
  SoundManager,
  SpriteComponentSystem,
  TextureHandler,
  TouchDevice,
} from "playcanvas";
import { Yard } from "./yard";

const canvas = document.getElementById("application-canvas") as HTMLCanvasElement;
const device = await createGraphicsDevice(canvas, { deviceTypes: ["webgl2"] });

const options = new AppOptions();
options.graphicsDevice = device;
options.mouse = new Mouse(canvas);
options.touch = new TouchDevice(canvas);
options.elementInput = new ElementInput(canvas);
options.soundManager = new SoundManager();
options.componentSystems = [
  RenderComponentSystem,
  CameraComponentSystem,
  LightComponentSystem,
  ScriptComponentSystem,
  SpriteComponentSystem,
  ParticleSystemComponentSystem,
  SoundComponentSystem,
  ScreenComponentSystem,
  ElementComponentSystem,
  ButtonComponentSystem,
];
options.resourceHandlers = [TextureHandler, AudioHandler];

const app = new AppBase(canvas);
app.init(options);
app.setCanvasFillMode(FILLMODE_FILL_WINDOW);
app.setCanvasResolution(RESOLUTION_AUTO);
addEventListener("resize", () => app.resizeCanvas());

const yard = await Yard.load(app);
app.start();

(globalThis as unknown as { game: object }).game = { app, yard };
