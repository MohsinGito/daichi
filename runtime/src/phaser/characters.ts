/**
 * Characters in content: a `sprite` node that names a `character` draws a registered sprite
 * sheet (`characters/<id>.character.json`) or a baked rig (doc 19). Kept apart from the other
 * visuals so only games that use characters carry the rig player.
 */
import Phaser from "phaser";
import { beat } from "../core/beats";
import { num, obj, pair, str } from "../core/json";
import { asShippedRig } from "../core/rig/live";
import { color } from "./assets";
import { type RigSprite, rigVisual } from "./rig";
import type { VisualCtx, VisualSpec } from "./visuals";
import { fitImage, setCharacterVisual } from "./visuals";

/** Turns character sprites on for content built in this page. */
export function useCharacters(): void {
  setCharacterVisual(characterSprite);
}

/**
 * A registered 2D character (`characters/<id>.character.json`) as an animated sprite: one Phaser
 * animation per clip (`<id>.<clip>`), playing `node.clip` (default `idle`). Clip events play their
 * moment where the sprite is.
 */
function characterSprite(
  ctx: VisualCtx,
  spec: VisualSpec,
): Phaser.GameObjects.Sprite | RigSprite | undefined {
  const { scene, content } = ctx;
  const node = spec.node;
  const id = str(node.character) ?? "";
  const ch = content.characters[id];
  if (ch?.dim === "rig") {
    const file = asShippedRig(content.rigs[id]);
    if (file) return rigVisual(ctx, spec, id, file);
    console.warn(
      content.rigUrls[id]
        ? `[daichi] character "${id}": its rig isn't loaded yet (await loadRigs first)`
        : `[daichi] character "${id}" has no baked rig yet (Use in game bakes it)`,
    );
    return undefined;
  }
  const source = str(ch?.source);
  const frame = obj(ch?.frame);
  const fw = num(frame?.w);
  const fh = num(frame?.h);
  if (!ch || !source || !fw || !fh) {
    if (!ch) console.warn(`[daichi] no character "${id}" (Use in game registers it)`);
    return undefined;
  }
  const key = ctx.assets.sheet(scene, source, fw, fh, ctx.retry);
  if (!key) return undefined;
  const fps = num(ch.fps) ?? 12;
  const clips = Array.isArray(ch.clips) ? ch.clips.map(obj).filter((c) => c !== undefined) : [];
  for (const clip of clips) {
    const name = str(clip.name);
    const range = pair(clip.frames);
    if (!name || !range) continue;
    const animKey = `${id}.${name}`;
    if (scene.anims.exists(animKey)) scene.anims.remove(animKey);
    scene.anims.create({
      key: animKey,
      frames: scene.anims.generateFrameNumbers(key, { start: range[0], end: range[1] }),
      frameRate: fps * (num(clip.speed) ?? 1),
      repeat: clip.loop === false ? 0 : -1,
    });
  }
  const sprite = scene.add.sprite(0, 0, key, 0);
  const clipName = str(node.clip) ?? "idle";
  const clip = clips.find((c) => str(c.name) === clipName);
  const range = pair(clip?.frames);
  const events = (Array.isArray(clip?.events) ? clip.events : [])
    .map(obj)
    .filter((e) => e !== undefined);
  if (events.length > 0 && range) {
    sprite.on(
      Phaser.Animations.Events.ANIMATION_UPDATE,
      (_a: unknown, f: Phaser.Animations.AnimationFrame) => {
        const at = range[0] + f.index - 1;
        for (const e of events) {
          const moment = str(e.moment);
          if (moment && num(e.frame) === at) beat({ moment, at: sprite });
        }
      },
    );
  }
  if (scene.anims.exists(`${id}.${clipName}`)) sprite.play(`${id}.${clipName}`);
  else console.warn(`[daichi] character "${id}" has no clip "${clipName}"`);
  const tint = color(content.tokens, node.tint);
  if (tint) sprite.setTint(tint.color);
  sprite.setFlipX(node.flipX === true || node.flip === "x" || node.flip === "xy");
  sprite.setData("daichi:clip", `${id}.${clipName}`);
  if (spec.size) fitImage(sprite, spec.size[0], spec.size[1], str(node.fit) ?? "contain");
  return sprite;
}
