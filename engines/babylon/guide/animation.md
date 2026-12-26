Characters in a Babylon.js game are 3D models, `.glb` files with clips of their own. Daichi's flat 2D characters aren't drawn by
this engine: tell the user so before making one for this game. A model and its clips are played like this:

```ts
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF/2.0";

const model = await LoadAssetContainerAsync("models/bumble.glb", scene);
if (scene.isDisposed) return;                       // the player left meanwhile
const { rootNodes, animationGroups } = model.instantiateModelsToScene((name) => name);
for (const root of rootNodes) root.parent = bumble; // your own node: that one you move and turn
animationGroups.find((clip) => clip.name === "walk")?.start(true);
```

`clip.stop()` the old one, `start(true)` the new; for a soft change let both play and move `setWeightForAllAnimatables`.
