## In Babylon.js

A burst is one particle system for each scene, played wherever something happens. One made anew each time, that disposes itself,
takes its picture along:

```ts
sparkle(at: Vector3, count: number, color: string) {
  this.burst.emitter = at.clone();
  this.burst.color1 = Color4.FromHexString(`${color}ff`);
  this.burst.colorDead = Color4.FromHexString(`${color}00`);
  this.burst.manualEmitCount = count; // the system runs all the time, with this at 0
}
```

Its `updateSpeed` is `1 / 60` for a life counted in seconds. A squash is `mesh.scaling` on a part inside the thing that has the body, a flash a
control over the whole UI, a shake an offset of the camera's target that dies out in `update(dt)`.
