Daichi's player for these flat characters isn't made for PlayCanvas yet: a character made in Animation plays in the app, and can't
be put in this game. For a 3D model with moves of its own (a `.glb`) use PlayCanvas's `anim` component:

```ts
const hero = (model.resource as ContainerResource).instantiateRenderEntity(); // model: a container asset
hero.addComponent("anim", { activate: true });
const { animations } = model.resource as unknown as { animations: Asset[] };
hero.anim?.assignAnimation("Run", animations[0]?.resource as AnimTrack);
hero.anim?.baseLayer?.play("Run");
```

A move that flat pictures show is a `sprite` component with clips, from a texture atlas.
