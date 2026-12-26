const canvas = document.getElementById("application-canvas");
const app = new pc.Application(canvas, { keyboard: new pc.Keyboard(window) });
app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
app.setCanvasResolution(pc.RESOLUTION_AUTO);
window.addEventListener("resize", () => app.resizeCanvas());
app.start();

// Scripts, as PlayCanvas's online editor writes them.
var Spin = pc.createScript("spin");
Spin.attributes.add("speed", { type: "number", default: 90, title: "Speed" });
Spin.prototype.update = function (dt) {
  this.entity.rotate(0, this.speed * dt, 0);
};

var Runner = pc.createScript("runner");
Runner.attributes.add("speed", { type: "number", default: 3 });
Runner.attributes.add("coins", { type: "entity", array: true });
Runner.prototype.initialize = function () {
  this.found = 0;
  this.ms = 0;
};
Runner.prototype.update = function (dt) {
  this.ms += dt * 1000;
  if (this.app.keyboard.isPressed(pc.KEY_RIGHT)) this.entity.translate(this.speed * dt, 0, 0);
  for (const coin of this.coins) {
    if (!coin.enabled) continue;
    if (coin.getPosition().distance(this.entity.getPosition()) < 0.8) this.take(coin);
  }
};
Runner.prototype.take = function (coin) {
  coin.enabled = false;
  this.found += 1;
  document.getElementById("score").textContent = `${this.found} coins`;
  this.app.fire("coin", this.found);
};

const camera = new pc.Entity("Camera");
camera.addComponent("camera", { clearColor: new pc.Color(0.4, 0.6, 0.75) });
camera.setPosition(0, 3, 9);
camera.setEulerAngles(-15, 0, 0);
app.root.addChild(camera);

const light = new pc.Entity("Light");
light.addComponent("light", { type: "directional", intensity: 1.2 });
light.setEulerAngles(45, 30, 0);
app.root.addChild(light);

const lane = new pc.Entity("Lane");
lane.addComponent("render", { type: "box" });
lane.setLocalScale(12, 0.2, 3);
app.root.addChild(lane);

const yellow = new pc.StandardMaterial();
yellow.diffuse = new pc.Color(1, 0.8, 0.2);
yellow.update();
const coins = [2, 4].map((x) => {
  const coin = new pc.Entity("Coin");
  coin.addComponent("render", { type: "cylinder", material: yellow });
  coin.addComponent("script");
  coin.script.create("spin", { attributes: { speed: 120 } });
  coin.setLocalPosition(x, 0.7, 0);
  coin.setLocalScale(0.8, 0.1, 0.8);
  app.root.addChild(coin);
  return coin;
});

const runner = new pc.Entity("Runner");
runner.addComponent("model", { type: "capsule" });
runner.addComponent("script");
runner.script.create("runner", { attributes: { speed: 3, coins } });
runner.setLocalPosition(-4, 1.1, 0);
app.root.addChild(runner);

window.game = { app, runner, coins, start: runner.getLocalPosition().clone() };
