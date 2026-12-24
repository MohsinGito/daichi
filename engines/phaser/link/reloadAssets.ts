/**
 * Asset files changed on disk (doc 25 Part E, dev only): reload them in place under the same key.
 * An image becomes a new texture with the same key and every object showing it switches to it
 * (same frame name); audio gets a new decoded buffer under the same key, so the next play uses it.
 *
 * Not reloaded: sprite sheets the game loads itself, and audio when the game runs on HTML5 audio
 * (no decoder to hand). Those wait for the next page load.
 */

import type { AssetFile } from "@daichi/kit";
import { assetUrl } from "@daichi/runtime/content/content";
import type Phaser from "phaser";
import type { DaichiGame } from "./plugin";

function bust(url: string): string {
  return `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${url}`));
    img.src = bust(url);
  });
}

/** Every game object in a scene, containers walked. */
function everyObject(scene: Phaser.Scene): Phaser.GameObjects.GameObject[] {
  const out: Phaser.GameObjects.GameObject[] = [];
  const walk = (list: Phaser.GameObjects.GameObject[]) => {
    for (const go of list) {
      out.push(go);
      const kids = (go as Phaser.GameObjects.Container).list;
      if (Array.isArray(kids)) walk(kids);
    }
  };
  walk(scene.children.list);
  return out;
}

type Textured = Phaser.GameObjects.GameObject & {
  texture?: { key?: string };
  frame?: { name?: string | number };
  setTexture?: (key: string, frame?: string | number) => unknown;
};

async function reloadImage(g: DaichiGame, path: string): Promise<void> {
  const textures = g.phaserGame.textures;
  if (!textures.exists(path)) return;
  const img = await loadImage(assetUrl(g.page.content, path));
  // Which objects show it, and on which frame, before the old texture goes.
  const users: Array<[Textured, string | number | undefined]> = [];
  for (const s of g.phaserGame.scene.getScenes(false)) {
    for (const go of everyObject(s) as Textured[]) {
      if (go.texture?.key === path && go.setTexture) users.push([go, go.frame?.name]);
    }
  }
  textures.remove(path);
  textures.addImage(path, img);
  for (const [go, frame] of users) {
    const name = frame !== undefined && textures.get(path).has(String(frame)) ? frame : undefined;
    go.setTexture?.(path, name);
  }
}

async function reloadAudio(g: DaichiGame, path: string): Promise<void> {
  const game = g.phaserGame;
  const context = (game.sound as unknown as { context?: BaseAudioContext }).context;
  if (!context || !game.cache.audio.exists(path)) return;
  const res = await fetch(bust(assetUrl(g.page.content, path)));
  if (!res.ok) throw new Error(`could not load ${path} (${res.status})`);
  const buffer = await context.decodeAudioData(await res.arrayBuffer());
  game.cache.audio.remove(path);
  game.cache.audio.add(path, buffer);
}

/** Reloads a changed file in place. */
export async function reloadAsset(g: DaichiGame, { kind, path }: AssetFile): Promise<void> {
  try {
    if (kind === "image") await reloadImage(g, path);
    else if (kind === "audio") await reloadAudio(g, path);
  } catch (err) {
    g.page.warn(`could not reload ${path}: ${err instanceof Error ? err.message : String(err)}`, {
      code: "asset.load",
      node: path,
    });
  }
}
