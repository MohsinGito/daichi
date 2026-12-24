// The page that Babylon's Playground gives with "Download".
var canvas = document.getElementById("renderCanvas");
window.engine = null;
window.scene = null;
window.sceneToRender = null;

var startRenderLoop = (engine) => {
  engine.runRenderLoop(() => {
    if (sceneToRender?.activeCamera) sceneToRender.render();
  });
};
var createDefaultEngine = () =>
  new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });

window.initFunction = async () => {
  window.engine = await createDefaultEngine();
  startRenderLoop(engine);
  window.scene = createScene();
};
initFunction().then(() => {
  scene.then((returnedScene) => {
    sceneToRender = returnedScene;
    window.game = window.pond;
  });
});

window.addEventListener("resize", () => {
  engine.resize();
});
