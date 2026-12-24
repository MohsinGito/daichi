## A place, in Three.js

There are no scene files here: the loader doesn't read `<id>.scene.json`, and Play › Scenes stays empty. A place is laid
out in code, or is one model made in a 3D program:

- **What stands in it are actors.** `content.actor("tree")` gives an `Object3D`: add it to the scene and place it. The
  user opens the actor by itself, and a change there shows in every one of them.
- **Where things stand is data**, in one file of its own (`src/level.ts`: a list of `{ x, z, turn }`), not spread through
  the code that builds them. Then "move the third rock" is one line to find.
- **What the user will want to try is a number in a tuning file**: how many trees, how wide the path, how high the camera.
- **To show a place** there is a Scenario that puts the player in it, or the camera over it.

```ts
import { ROCKS } from "./level";

for (const at of ROCKS) {
  const rock = content.actor("rock");
  rock.position.set(at.x, 0, at.z);
  rock.rotation.y = (at.turn * Math.PI) / 180;
  scene.add(rock);
}
```

In Scene view the user can pick a thing of the running game. One from an actor file changes in its file; one made in code
shows its values but can't be changed there.
