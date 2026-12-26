// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * Asset helpers for Phaser: token colours, and textures loaded on demand. A texture's key is the
 * image's path (`assets/ui/gem.png`), so a game that preloads with the same keys never waits; a
 * frame of a sheet the game loaded itself is drawn from that sheet.
 */

import type { Content } from "../content/content";
import { assetUrl } from "../content/content";
import type { IssueDetail } from "../content/dev";
import type { Json, JsonObject } from "../content/json";
import { obj, str } from "../content/json";
import type Phaser from "phaser";

export interface Color {
  color: number;
  alpha: number;
  css: string;
}

/** A colour from a token name (`flame`) or hex (`#RGB`, `#RRGGBB`, `#RRGGBBAA`). */
export function color(tokens: JsonObject, value: Json | undefined): Color | undefined {
  let v = str(value);
  if (!v) return undefined;
  const named = str(obj(tokens.color)?.[v]);
  if (named) v = named;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(v);
  if (!m?.[1]) return undefined;
  let hex = m[1];
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
  const color = Number.parseInt(hex.slice(0, 6), 16);
  const alpha = hex.length === 8 ? Number.parseInt(hex.slice(6), 16) / 255 : 1;
  return { color, alpha, css: `#${hex.slice(0, 6)}` };
}

/** Where an image is drawn from: a texture key, and its frame in a sheet. */
export interface TextureRef {
  key: string;
  frame?: string;
}

/**
 * An image's frame in a sheet the game loaded itself, named after one of the image's folders:
 * `assets/PNG/ui/gem.png` is the frame `ui/gem` of `ui`.
 */
function loadedFrame(scene: Phaser.Scene, path: string): TextureRef | undefined {
  const parts = path.replace(/\.png$/i, "").split("/");
  for (const [i, key] of parts.slice(0, -1).entries()) {
    const frame = parts.slice(i).join("/");
    if (scene.textures.exists(key) && scene.textures.get(key).has(frame)) return { key, frame };
  }
  return undefined;
}

/** Loads textures the first time content asks for them. */
export class Assets {
  private waiting = new Map<string, Array<() => void>>();
  /** Files that failed once; they aren't requested again (one warning, not one per tap). */
  private failed = new Set<string>();

  constructor(
    private readonly content: () => Content,
    /** Reports a file that failed to load (the runtime's `warn`, so Daichi's checks see it). */
    private readonly report: (message: string, detail: IssueDetail) => void = (m) =>
      console.warn(`[content] ${m}`),
  ) {}

  /**
   * The texture (and sheet frame) to draw an image with once it is ready; otherwise starts
   * loading it and calls `onReady` later.
   */
  texture(scene: Phaser.Scene, path: string, onReady: () => void): TextureRef | undefined {
    if (scene.textures.exists(path)) return { key: path };
    const own = loadedFrame(scene, path);
    if (own) return own;
    this.queue(scene, path, onReady);
    return undefined;
  }

  private queue(scene: Phaser.Scene, path: string, onReady: () => void): void {
    if (this.failed.has(path)) return;
    const list = this.waiting.get(path);
    if (list) {
      list.push(onReady);
      return;
    }
    this.waiting.set(path, [onReady]);
    const complete = `filecomplete-image-${path}`;
    const end = (): Array<() => void> => {
      scene.load.off(complete, done).off("loaderror", failed);
      scene.events.off("shutdown", gone);
      const cbs = this.waiting.get(path) ?? [];
      this.waiting.delete(path);
      return cbs;
    };
    const done = () => {
      for (const cb of end()) cb();
    };
    const failed = (file: Phaser.Loader.File) => {
      if (file.key !== path) return;
      end();
      this.report(`could not load image ${path} (${String(file.url)})`, {
        code: "asset.load",
        node: path,
      });
      this.failed.add(path);
    };
    // A scene that ends forgets what it was loading: who still wants it (another scene) asks again,
    // once this one's objects are gone.
    const gone = () => {
      const cbs = end();
      queueMicrotask(() => {
        for (const cb of cbs) cb();
      });
    };
    scene.load.once(complete, done).on("loaderror", failed);
    scene.events.once("shutdown", gone);
    scene.load.image(path, assetUrl(this.content(), path));
    if (!scene.load.isLoading()) scene.load.start();
  }
}
