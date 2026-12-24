/**
 * What is in the scenes on screen: what was built from content files, and what the game's code
 * made, each with its parts.
 */
import type { Thing } from "@daichi/kit";
import type Phaser from "phaser";
import type { NodeOrigin } from "../loader/world";
import { codeObjects, partsOf, shownScenes, worldId } from "./pick";
import type { DaichiGame } from "./plugin";
import { codeId, siteOf } from "./sites";

type GameObject = Phaser.GameObjects.GameObject;

/** A generated id as a name (`3b0306f0-9936-…`): no use to somebody who reads the list. */
const GENERATED = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What a code-made object is called: its name, its text, its texture, or its type. */
function nameOf(go: GameObject): string {
  if (go.name && !GENERATED.test(go.name)) return go.name;
  const { text, texture } = go as unknown as { texture?: { key?: string }; text?: unknown };
  // A text's own words (its texture is a canvas with a generated key).
  if (typeof text === "string" && text.trim()) return text.trim().slice(0, 24);
  const key = texture?.key;
  if (key && key !== "__DEFAULT" && key !== "__MISSING" && !GENERATED.test(key)) return key;
  return go.type;
}

export function tree(g: DaichiGame): Thing[] {
  const out: Thing[] = [];
  const add = (go: GameObject, thing: Pick<Thing, "id" | "name" | "source">, parent?: string) => {
    const visible = (go as { visible?: boolean }).visible !== false;
    out.push({ ...thing, type: go.type, visible, ...(parent ? { parent } : {}) });
  };

  const built = (go: GameObject, parent?: string) => {
    const origin = go.getData?.("daichi:origin") as NodeOrigin | undefined;
    if (!origin) return;
    const id = worldId(origin, go);
    const name = (go.getData("daichi:name") as string | undefined) ?? (go.name || go.type);
    add(go, { id, name, source: { file: origin.file, pointer: origin.pointer } }, parent);
    for (const part of partsOf(go)) if (part.getData?.("daichi:name")) built(part, id);
  };

  const made = (go: GameObject, scene: string, parent?: string) => {
    const id = codeId(go, scene);
    const code = siteOf(go) ?? `untraced in ${scene}`;
    add(go, { id, name: nameOf(go), source: { code } }, parent);
    for (const part of partsOf(go))
      if (part.getData?.("daichi:origin")) built(part, id);
      else made(part, scene, id);
  };

  for (const { phaserScene } of shownScenes(g)) {
    for (const go of phaserScene.children.list) {
      if (go.getData?.("daichi:editor")) continue;
      // A scene file's or the stage's own container isn't a thing of the game.
      const holds =
        go.getData?.("daichi:scene") !== undefined || go.getData?.("daichi:stage") === true;
      for (const root of holds ? partsOf(go) : [go]) built(root);
    }
    for (const go of codeObjects(phaserScene)) made(go, phaserScene.sys.settings.key);
  }
  return out;
}
