import {
  AppBase,
  AppOptions,
  Color,
  Entity,
  LightComponentSystem,
  NullGraphicsDevice,
} from "playcanvas";
import { expect, test, vi } from "vitest";
import { noteLines } from "./things";
import { fieldsOf, setField } from "./values";

// It needs a page.
vi.mock("@daichi/kit", () => ({ madeBy: () => undefined, madeHere: () => undefined }));

const canvas = Object.assign(new EventTarget(), { width: 1, height: 1 });
const app = new AppBase(canvas as unknown as HTMLCanvasElement);
const options = new AppOptions();
options.graphicsDevice = new NullGraphicsDevice(canvas as unknown as HTMLCanvasElement);
options.componentSystems = [LightComponentSystem];
app.init(options);
noteLines(app);

const valuesOf = (entity: Entity) =>
  Object.fromEntries(fieldsOf(entity).map(({ key, value }) => [key, value]));

test("angles stay as code gave them, not as the engine works them out", () => {
  const fan = new Entity("Fan");
  fan.setLocalEulerAngles(0, 135, 0);
  expect(fan.getLocalEulerAngles().x).toBeCloseTo(180);
  expect(valuesOf(fan)).toMatchObject({ rotationX: 0, rotationY: 135, rotationZ: 0 });

  fan.setLocalEulerAngles(0, 400, 0);
  expect(valuesOf(fan)).toMatchObject({ rotationX: 0, rotationY: 400, rotationZ: 0 });
  fan.setLocalEulerAngles(0, 135, 0);
  fan.rotateLocal(0, 30, 0);
  const { rotationX, rotationY, rotationZ } = valuesOf(fan);
  expect(rotationX).toBeCloseTo(0);
  expect(rotationY).toBeCloseTo(165);
  expect(rotationZ).toBeCloseTo(0);
});

test("a place is in the world when code says it there", () => {
  const ship = new Entity("Ship");
  ship.setLocalPosition(10, 0, 0);
  app.root.addChild(ship);
  const flag = new Entity("Flag");
  ship.addChild(flag);
  flag.setPosition(12, 3, 0);
  expect(valuesOf(flag)).toMatchObject({ x: 12, y: 3, z: 0 });
  setField(flag, "y", 5);
  expect(flag.getLocalPosition()).toMatchObject({ x: 2, y: 5, z: 0 });
});

test("what stands in a component is read and set by its name there", () => {
  const lamp = new Entity("Lamp");
  lamp.addComponent("light", { type: "omni", color: new Color(1, 0, 0), intensity: 2 });
  expect(valuesOf(lamp)).toMatchObject({ "light.color": "#ff0000", "light.intensity": 2 });
  setField(lamp, "light.color", "#00ff00");
  setField(lamp, "light.intensity", 3);
  expect(lamp.light?.color).toMatchObject({ r: 0, g: 1, b: 0 });
  expect(lamp.light?.intensity).toBe(3);
});
