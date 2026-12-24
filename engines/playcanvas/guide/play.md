## A place, in PlayCanvas

There are no scene files here, and Play › Scenes stays empty. A place is laid out in code, in one file of its own:

- **Each thing one would move stands written out**, with its own name and its numbers in the calls. In Scene view the user
  drags it with PlayCanvas's own handles, and Daichi writes the new numbers in that line:

  ```ts
  const pier = new Entity("Pier");
  pier.addComponent("render", { type: "box", material: paint("#9a6a42") });
  pier.setLocalPosition(-6.4, 0.55, -3);
  pier.setLocalScale(4.4, 0.5, 14);
  app.root.addChild(pier);
  ```

- **Many of the same kind are a list** at the top of the file (`const HOUSES = [{ x: -22, z: -25, wall: "#e2745d" }, …]`) and one
  loop. Those can't be dragged; "move the third house" is still one line to find.
- **A thing of several pieces is one entity**, so that a click takes all of it and a drag moves it. Its pieces are mesh instances,
  each on a node of its own:

  ```ts
  function piece(of: Entity, mesh: Mesh, material: Material, at: Vec3, size: Vec3) {
    const node = new GraphNode();
    node.setLocalPosition(at);
    node.setLocalScale(size);
    of.addChild(node);
    return new MeshInstance(mesh, material, node);
  }
  const box = Mesh.fromGeometry(app.graphicsDevice, new BoxGeometry());
  const bench = new Entity("Bench");
  bench.setLocalPosition(4.3, 0, -0.5);
  bench.addComponent("render", {
    meshInstances: [
      piece(bench, box, wood, new Vec3(0, 0.55, 0), new Vec3(2.2, 0.1, 0.6)),
      piece(bench, box, wood, new Vec3(0, 1.05, -0.3), new Vec3(2.2, 0.36, 0.08)),
    ],
  });
  app.root.addChild(bench);
  ```

  With an entity for each piece under one parent, the whole still moves, but the user has to pick the parent in the list.
- **A model from a 3D program** is a container asset:

  ```ts
  const level = new Asset("level", "container", { url: "models/level.glb" });
  // once loaded:
  const place = (level.resource as ContainerResource).instantiateRenderEntity();
  place.name = "Level";
  app.root.addChild(place);
  ```

  Its own parts show in the list and can be looked at, not changed. Move the whole, or take one by name: `place.findByName("Door")`.
- **Physics** goes on the entity that is what one bumps into: `collision` with its size, `rigidbody` with its type
  (`static`, `dynamic`, `kinematic`). Bodies don't follow a scale, so leave a body's entity at scale 1 and put the
  picture on a child.
- **To show a place** there is a Scenario that puts the player in it, or the camera over it.
