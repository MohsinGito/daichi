## A place, in Babylon.js

There are no scene files here, and Play › Scenes stays empty. A place is a file of its own that says what stands where, one
after the other, with Babylon's own functions and plain numbers. Then the user can open a Scenario in Scene view, take hold of a
thing, move, turn or size it, and Daichi writes it into that line:

```ts
// src/levels/garden.ts
export function garden(level: Level) {
  const { scene } = level;
  const step = CreateCylinder("Step", { height: 1, diameter: 5 }, scene);
  step.position = new Vector3(6.2, 0.4, 15.5);
  const ledge = CreateCylinder("Ledge", { height: 1, diameter: 5 }, scene);
  ledge.position = new Vector3(7, 1.2, 22.5);
  level.island(step, ledge); // paints them, and gives them a body
}
```

- What is made in a loop, or in a function that gets the place as a number, is shown there and stays locked.
- What the user will want to try with a slider is a number in a tuning file.
- **To show a place** there is a Scenario that puts the player in it. In Scene view it stands still, seen through the game's own camera.
