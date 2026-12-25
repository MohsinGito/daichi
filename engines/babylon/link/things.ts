/**
 * What is in a Babylon.js game, for Daichi's list: nodes (meshes, groups, lights, cameras), sprites,
 * particle systems, and the controls of `@babylonjs/gui`. A game may not have that package, so its
 * controls are known by what they answer, never by an import.
 */

import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Node } from "@babylonjs/core/node";
import type { IParticleSystem } from "@babylonjs/core/Particles/IParticleSystem";
import type { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import type { Sprite } from "@babylonjs/core/Sprites/sprite";
import type { ISpriteManager } from "@babylonjs/core/Sprites/spriteManager";
import type { Scene } from "@babylonjs/core/scene";
import type { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture";
import type { Button } from "@babylonjs/gui/2D/controls/button";
import type { Container } from "@babylonjs/gui/2D/controls/container";
import type { Control } from "@babylonjs/gui/2D/controls/control";
import { madeBy, madeHere, type Thing } from "@daichi/kit";
import { eachIn } from "./library";

/** One thing of the engine's, whatever its kind. */
export type Item = { id: string; scene: Scene; parent?: string } & (
  | { kind: "node"; it: Node }
  | { kind: "sprites"; it: ISpriteManager }
  | { kind: "sprite"; it: Sprite }
  | { kind: "particles"; it: IParticleSystem }
  | { kind: "ui"; it: AdvancedDynamicTexture }
  | { kind: "control"; it: Control; ui: AdvancedDynamicTexture }
);

// --- which line made it --------------------------------------------------------------------------

/** Notes the line that makes each thing in a scene. Call it before anything is in the scene. */
export function noteLines(scene: Scene): void {
  // A node goes into one of these while the game's own line still runs; the events come later.
  const { addMesh, addTransformNode, addLight, addCamera, addTexture } = scene;
  const noted = <A extends unknown[]>(add: (this: Scene, node: Node, ...rest: A) => void) =>
    function (this: Scene, node: Node, ...rest: A) {
      madeHere(node);
      add.call(this, node, ...rest);
    };
  scene.addMesh = noted(addMesh as (node: Node, recursive?: boolean) => void);
  scene.addTransformNode = noted(addTransformNode as (node: Node) => void);
  scene.addLight = noted(addLight as (node: Node) => void);
  scene.addCamera = noted(addCamera as (node: Node) => void);
  eachIn(scene.particleSystems, madeHere);
  scene.addTexture = function (texture) {
    if (isUi(texture)) noteUi(texture);
    addTexture.call(this, texture);
  };
  // Not there before the first sprite.
  whenSet(scene, "spriteManagers", (managers) =>
    eachIn(managers ?? [], (manager) => {
      madeHere(manager);
      eachIn(manager.sprites, madeHere);
    }),
  );
}

const isUi = (texture: { getClassName(): string }): texture is AdvancedDynamicTexture =>
  texture.getClassName() === "AdvancedDynamicTexture";

/** The mesh a UI is drawn on. */
export const meshOf = new WeakMap<AdvancedDynamicTexture, AbstractMesh>();
const containers = new WeakSet<object>();

/** A UI is noted while it is made: it has no controls yet. */
function noteUi(ui: AdvancedDynamicTexture): void {
  madeHere(ui);
  const { attachToMesh } = ui;
  ui.attachToMesh = function (mesh, ...rest) {
    meshOf.set(this, mesh);
    attachToMesh.call(this, mesh, ...rest);
  };
  whenSet(ui, "_rootContainer" as "rootContainer", (root) => {
    // Every container puts its controls in with this one method.
    let owner: Container = Object.getPrototypeOf(root);
    while (!Object.hasOwn(owner, "addControl")) owner = Object.getPrototypeOf(owner);
    if (containers.has(owner)) return;
    containers.add(owner);
    const { addControl } = owner;
    owner.addControl = function (this: Container, control) {
      // `Button.CreateSimpleButton(…)` puts the words in itself: that line makes the button.
      if (control && this.name && control.name === `${this.name}_button`) madeHere(this);
      if (control) madeHere(control);
      return addControl.call(this, control);
    };
  });
}

/** Calls `run` once with what a field gets, before the field has it. */
function whenSet<T extends object, K extends keyof T>(
  it: T,
  key: K,
  run: (value: T[K]) => void,
): void {
  if (it[key]) {
    run(it[key]);
    return;
  }
  Object.defineProperty(it, key, {
    configurable: true,
    enumerable: true,
    get: () => undefined,
    set(value: T[K]) {
      if (value) run(value);
      if (value)
        Object.defineProperty(it, key, {
          configurable: true,
          enumerable: true,
          writable: true,
          value,
        });
    },
  });
}

// --- everything in the picture ---------------------------------------------------------------------

export function itemsOf(scene: Scene): Item[] {
  const items: Item[] = [];
  const screens = scene.textures.filter(isUi);
  const ui = (it: AdvancedDynamicTexture, parent?: string) => {
    const id = numbered("ui", it);
    items.push({ kind: "ui", id, scene, it, ...(parent && { parent }) });
    for (const child of it.rootContainer.children) control(child, it, id);
  };
  const control = (it: Control, ui: AdvancedDynamicTexture, parent: string) => {
    const id = numbered("control", it);
    items.push({ kind: "control", id, scene, it, ui, parent });
    const { children = [], textBlock } = it as Partial<Button>;
    // The words of a button are the button's own.
    for (const child of children) if (child !== textBlock) control(child, ui, id);
  };
  const node = (it: Node, parent?: string) => {
    // What Babylon's own Inspector hides too: helpers of the engine's.
    if (it.reservedDataStore?.hidden) return;
    const id = `node-${it.uniqueId}`;
    items.push({ kind: "node", id, scene, it, ...(parent && { parent }) });
    for (const screen of screens) if (meshOf.get(screen) === it) ui(screen, id);
    for (const child of it.getChildren(undefined, true)) node(child, id);
  };
  for (const root of scene.rootNodes) node(root);
  for (const manager of scene.spriteManagers ?? []) {
    const parent = numbered("sprites", manager);
    items.push({ kind: "sprites", id: parent, scene, it: manager });
    for (const it of manager.sprites)
      items.push({ kind: "sprite", id: numbered("sprite", it), scene, it, parent });
  }
  for (const it of scene.particleSystems)
    items.push({ kind: "particles", id: numbered("particles", it), scene, it });
  for (const screen of screens) if (!meshOf.has(screen)) ui(screen);
  return items;
}

/** Not all of them have a number of their own, in every release. */
const numbers = new WeakMap<object, number>();
let last = 0;
function numbered(kind: string, it: object): string {
  const own = numbers.get(it) ?? ++last;
  numbers.set(it, own);
  return `${kind}-${own}`;
}

export const isMesh = (it: Node): it is AbstractMesh => "getTotalVertices" in it;

/** Whether it is drawn, as far as it says so itself. */
export function isShown(item: Item): boolean {
  switch (item.kind) {
    case "node":
      return (
        item.it.isEnabled() && !(isMesh(item.it) && !(item.it.isVisible && item.it.visibility))
      );
    case "sprites":
      return true;
    case "sprite":
      return item.it.isVisible;
    case "particles":
      return (item.it as Partial<ParticleSystem>).isAlive?.() ?? item.it.isStarted();
    case "ui":
      return item.it.rootContainer.isVisible;
    case "control": {
      // What it is in counts too: a game hides a whole screen at once.
      let at: Control | null = item.it;
      while (at?.isVisible && at.alpha > 0) at = at.parent;
      return !at;
    }
  }
}

export function thingOf(item: Item): Thing {
  const { id, it, parent } = item;
  const code = madeBy(it);
  const type = typeOf(item);
  return {
    id,
    // One on a mesh is called by a number that is another one each time.
    name: item.kind === "ui" && meshOf.has(item.it) ? type : it.name || type,
    type,
    visible: isShown(item),
    ...(parent && { parent }),
    ...(code && { source: { code } }),
  };
}

function typeOf({ kind, it }: Item): string {
  if (kind === "sprite") return "Sprite";
  if (kind === "sprites") return "SpriteManager";
  if (kind === "ui") return "UI";
  return it.getClassName();
}
