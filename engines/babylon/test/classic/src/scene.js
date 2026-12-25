// A pond in plain script, as code from Babylon's Playground is written.
window.createScene = async () => {
  var scene = new BABYLON.Scene(engine);
  scene.clearColor = new BABYLON.Color4(0.6, 0.78, 0.85, 1);

  var camera = new BABYLON.ArcRotateCamera(
    "camera",
    -Math.PI / 2,
    1.1,
    12,
    new BABYLON.Vector3(0, 0.5, 0),
    scene,
  );
  camera.wheelPrecision = 50;
  var light = new BABYLON.HemisphericLight("light", new BABYLON.Vector3(0.3, 1, -0.4), scene);
  light.intensity = 0.9;

  var water = BABYLON.MeshBuilder.CreateDisc("water", { radius: 6, tessellation: 48 }, scene);
  water.rotation.x = Math.PI / 2;
  water.material = new BABYLON.StandardMaterial("blue", scene);
  water.material.diffuseColor = new BABYLON.Color3(0.25, 0.5, 0.7);

  var duck = BABYLON.MeshBuilder.CreateSphere("duck", { diameterX: 1.4, diameterY: 0.9 }, scene);
  duck.position = new BABYLON.Vector3(-1, 0.3, 0);
  var yellow = new BABYLON.StandardMaterial("yellow", scene);
  yellow.diffuseColor = BABYLON.Color3.FromHexString("#f5c542");
  duck.material = yellow;

  var leaf = BABYLON.Mesh.CreateCylinder("leaf", 0.1, 1.6, 1.6, 24, 1, scene);
  leaf.position.x = 2.5;
  leaf.position.z = 1.5;

  // It comes a moment later than the scene.
  await new Promise((done) => {
    setTimeout(done, 30);
  });
  var stone = BABYLON.MeshBuilder.CreateBox("stone", { size: 1 }, scene);
  stone.position.set(3, 0.4, -1.5);
  stone.rotation.y = 0.5;

  var ui = BABYLON.GUI.AdvancedDynamicTexture.CreateFullscreenUI("UI");
  var count = new BABYLON.GUI.TextBlock("count", "Laps 0");
  count.color = "white";
  count.fontSize = 28;
  count.top = "-150px";
  ui.addControl(count);

  scene.onKeyboardObservable.add((info) => {
    if (info.type === BABYLON.KeyboardEventTypes.KEYDOWN && info.event.code === "ArrowRight")
      duck.position.x += 0.4;
  });
  scene.registerBeforeRender(() => {
    pond.ms += engine.getDeltaTime();
  });

  window.pond = {
    ms: 0,
    laps: 0,
    duck: duck,
    swim: (laps) => {
      pond.laps = laps;
      count.text = `Laps ${laps}`;
    },
  };
  return scene;
};
