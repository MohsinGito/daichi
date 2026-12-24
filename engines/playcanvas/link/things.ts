/** What is in a PlayCanvas game, for Daichi's list: its entities, and which line of code made each. */
import { madeBy, madeHere, type Thing } from "@daichi/kit";
import type { AppBase, Entity, GraphNode, Vec3 } from "playcanvas";

// --- which line made it --------------------------------------------------------------------------

/**
 * What code calls on an entity it has just made. `new Entity(…)` itself tells nobody; the first of
 * these does, and Daichi's `code.json` leads from there to where it was made.
 */
const FIRST_CALLS = [
  "addComponent",
  "setPosition",
  "setLocalPosition",
  "setEulerAngles",
  "setLocalEulerAngles",
  "setRotation",
  "setLocalRotation",
  "setLocalScale",
  "lookAt",
  "translate",
  "translateLocal",
  "rotate",
  "rotateLocal",
  "reparent",
] as const;

/** The angles code gave: the engine keeps a quaternion, and would answer 45° for 135° and a half turn. */
export const anglesOf = new WeakMap<GraphNode, { x: number; y: number; z: number }>();
/** Whether code places it in the world, not in its parent. */
export const placedInWorld = new WeakMap<GraphNode, boolean>();
export const turnedInWorld = new WeakMap<GraphNode, boolean>();

type Method = (this: GraphNode, ...args: unknown[]) => unknown;
/** The entity classes that are listened to: each library that makes an app here has its own. */
const heard = new WeakSet<object>();

/** Runs `first` before each call of a method, wherever it stands above the class. */
function before(
  type: object,
  name: string,
  first: (node: GraphNode, args: unknown[], wrapper: Method) => void,
): void {
  let owner = type;
  while (!Object.hasOwn(owner, name)) {
    owner = Object.getPrototypeOf(owner);
    if (!owner) return;
  }
  const methods = owner as Record<string, Method>;
  const method = methods[name] as Method;
  const wrapper: Method = function (...args) {
    first(this, args, wrapper);
    return method.apply(this, args);
  };
  methods[name] = wrapper;
}

/** Notes the line that makes each entity from here on, and how code places it. */
export function noteLines(app: AppBase): void {
  const type = Object.getPrototypeOf(app.root);
  if (heard.has(type)) return;
  heard.add(type);
  const firstOf = (map: WeakMap<GraphNode, boolean>, local: string, world: string) => {
    for (const name of [local, world])
      before(type, name, (node) => {
        if (!map.has(node)) map.set(node, name === world);
      });
  };
  firstOf(placedInWorld, "setLocalPosition", "setPosition");
  firstOf(turnedInWorld, "setLocalEulerAngles", "setEulerAngles");
  for (const name of ["setLocalEulerAngles", "setEulerAngles"])
    before(type, name, (node, [x, y, z]) => {
      const to = typeof x === "object" ? (x as Vec3) : { x, y, z };
      const angles = anglesOf.get(node) ?? { x: 0, y: 0, z: 0 };
      Object.assign(angles, { x: to.x, y: to.y, z: to.z });
      anglesOf.set(node, angles);
    });

  // The last ones around a method: right before them is the line that calls it.
  // One that is in the game already was made before: by React, a web component or the engine.
  const note = (node: GraphNode, wrapper: Method) => {
    if (!node.parent) madeHere(node, [wrapper]);
  };
  for (const name of FIRST_CALLS) before(type, name, (node, _, wrapper) => note(node, wrapper));
  for (const name of ["addChild", "insertChild"])
    before(type, name, (_, [child], wrapper) => note(child as GraphNode, wrapper));
}

// --- everything in the game ----------------------------------------------------------------------

/** One of Daichi's own, such as its handles. */
const ours = new WeakSet<GraphNode>();
export const hide = (node: GraphNode): void => {
  ours.add(node);
};

export const isEntity = (node: GraphNode): node is Entity => "c" in node;

/** Every entity in the game, a parent before its children. */
export function entitiesOf(app: AppBase): Entity[] {
  const all: Entity[] = [];
  const walk = (node: GraphNode) => {
    for (const child of node.children) {
      if (ours.has(child)) continue;
      if (isEntity(child)) all.push(child);
      walk(child);
    }
  };
  walk(app.root);
  return all;
}

const ids = new WeakMap<GraphNode, string>();

/**
 * Every entity by its id: the names on the way to it, and a number (`Level~1/Coin~3`). So one is
 * still selected when its page has loaded again.
 */
export function byId(app: AppBase): Map<string, Entity> {
  const all = entitiesOf(app);
  const taken = new Set(all.map((entity) => ids.get(entity)));
  const found = new Map<string, Entity>();
  const last = new Map<string, number>();
  for (const entity of all) {
    let id = ids.get(entity);
    if (!id) {
      const inside = entity.parent && ids.get(entity.parent);
      const path = `${inside ? `${inside}/` : ""}${entity.name}`;
      let n = last.get(path) ?? 0;
      do id = `${path}~${++n}`;
      while (taken.has(id));
      last.set(path, n);
      ids.set(entity, id);
    }
    found.set(id, entity);
  }
  return found;
}

export const idOf = (entity: Entity): string | undefined => ids.get(entity);

/** What an entity is, by the first of these components that it has. */
const TYPES: [component: string, type: string][] = [
  ["camera", "Camera"],
  ["light", "Light"],
  ["screen", "Screen"],
  ["button", "Button"],
  ["element", ""],
  ["particlesystem", "Particle System"],
  ["sprite", "Sprite"],
  ["gsplat", "Splat"],
  ["render", "Render"],
  ["model", "Model"],
  ["sound", "Sound"],
  ["rigidbody", "Rigid Body"],
  ["collision", "Collision"],
];

function typeOf(entity: Entity): string {
  const [has, type] = TYPES.find(([component]) => component in entity.c) ?? [];
  if (has !== "element") return type ?? "Entity";
  const kind = entity.element?.type ?? "group";
  return `${kind[0]?.toUpperCase()}${kind.slice(1)}`;
}

/** The list. A model's bones are left out, but for one that holds something. */
export function thingsOf(app: AppBase): Thing[] {
  const all = byId(app);
  const shown = new Set<GraphNode>();
  for (const entity of all.values()) {
    if (Object.keys(entity.c).length === 0 && !madeBy(entity)) continue;
    for (let up: GraphNode | null = entity; up && !shown.has(up); up = up.parent) shown.add(up);
  }
  return [...all].flatMap(([id, entity]): Thing[] => {
    if (!shown.has(entity)) return [];
    const type = typeOf(entity);
    const parent = entity.parent && ids.get(entity.parent);
    const code = madeBy(entity);
    return [
      {
        id,
        name: entity.name && entity.name !== "Untitled" ? entity.name : type,
        type,
        visible: entity.enabled,
        ...(parent && { parent }),
        ...(code && { source: { code } }),
      },
    ];
  });
}
