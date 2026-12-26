/**
 * A character as pictures (`daichi anim export`), for engines that can't play the rig: every move
 * drawn picture by picture, for each outfit. A picture is cut to what it shows and placed from the
 * feet, and the same picture is drawn once however often it is shown. The core packs them
 * (`crates/engine/src/anim_sheet.rs`).
 */

import { applyClip } from "../../src/rig/apply";
import { type DrawCommand, drawBounds, drawList } from "../../src/rig/draw";
import { opaqueBox } from "../../src/rig/geom";
import { Rig } from "../../src/rig/pose";
import { type Bitmap, blank, rasterize, straight } from "../../src/rig/raster";
import { type BakeResult, type Character, loadCharacter, solveMoves } from "./tool";

/** How tall a character is drawn when nobody says a size, pixels. One painted smaller stays so. */
const HEIGHT = 256;
/** How long a loop runs before its first picture, so hair and cloth swing as they do in the game. */
const SETTLE = 2;
/** Dangles are stepped at least this often a second, as a game does. */
const STEPS = 60;

export interface ExportOptions {
  /** Pictures a second. */
  fps: number;
  /** Size as a share of the painted one. */
  scale?: number;
  /** Only these moves, and only these outfits beside the base. */
  moves?: string[];
  outfits?: string[];
}

/** One picture: its size, and where its top left corner is from the feet (x right, y down). */
export interface Frame {
  size: [number, number];
  at: [number, number];
}

export interface ExportedMove {
  /** Its own rate: the nearest to the one asked for at which it lasts as long as it should. */
  fps: number;
  loop: boolean;
  /** The pictures it shows, one after the other. */
  frames: number[];
  /** Its named moments: seconds in, and the picture shown then (the place in `frames`). */
  beats: { t: number; frame: number; kind: string; value: string; data?: number | string }[];
}

export interface Exported {
  scale: number;
  /** The body's height at that scale. */
  height: number;
  frames: Frame[];
  moves: Record<string, ExportedMove>;
  /** Outfit → move → the pictures it shows, as many as the move's own. */
  outfits: Record<string, Record<string, number[]>>;
  failed: BakeResult["failed"];
}

const short = (v: number) => Math.round(v * 1e4) / 1e4;

type Move = ReturnType<typeof solveMoves>["moves"][number];

/** Draws every move; `keep` gets the pictures (straight alpha) in the order of `frames`. */
export function exportCharacter(
  c: Character,
  options: ExportOptions,
  keep: (picture: Bitmap) => void,
): Exported {
  const scale =
    options.scale ?? Math.min(1, Math.max(1, Math.round((HEIGHT / c.built.height) * 1000)) / 1000);
  // Smaller than painted: drawn at twice the size from smaller paintings, then averaged.
  const sharp = scale < 1 ? 2 : 1;
  const zoom = scale * sharp;
  const drawn =
    zoom < 1
      ? loadCharacter({
          ...c.input,
          images: new Map([...c.input.images].map(([name, img]) => [name, shrink(img, zoom)])),
        })
      : c;
  const { moves, failed } = solveMoves(drawn);
  const frames: Frame[] = [];
  const known = new Map<string, number>();
  const picture = (list: DrawCommand[]): number => {
    const key = keyOf(list);
    let at = known.get(key);
    if (at === undefined) {
      const { image, ...frame } = draw(list, drawn.pages, scale, sharp);
      at = frames.push(frame) - 1;
      known.set(key, at);
      keep(image);
    }
    return at;
  };
  const out: Exported = {
    scale,
    height: Math.round(c.built.height * scale),
    frames,
    moves: {},
    outfits: {},
    failed,
  };
  const wanted = moves.filter((m) => !options.moves || options.moves.includes(m.name));
  for (const move of wanted) {
    const { rate, count, loop } = timing(move, options.fps);
    out.moves[move.name] = {
      fps: short(rate),
      loop,
      frames: posed(drawn, move, options.fps).map(picture),
      beats: move.clip.events.map((e) => {
        const near = Math.round(e.t * rate);
        return {
          t: short(e.t),
          frame: loop ? near % count : Math.min(near, count - 1),
          kind: e.name,
          value: e.string ?? "",
          ...(e.data !== undefined ? { data: e.data } : {}),
        };
      }),
    };
  }
  for (const { name, support } of drawn.built.rig.outfits.slice(1)) {
    if (support || (options.outfits && !options.outfits.includes(name))) continue;
    out.outfits[name] = Object.fromEntries(
      wanted.map((m) => [m.name, posed(drawn, m, options.fps, name).map(picture)]),
    );
  }
  return out;
}

/**
 * How a move is cut into pictures. A loop's last picture is the one before it starts again; any
 * other move ends on its last pose.
 */
function timing(move: Move, fps: number) {
  const loop = move.kind === "loop";
  const steps = Math.max(1, Math.round(move.clip.length * fps));
  return { loop, steps, count: loop ? steps : steps + 1, rate: steps / move.clip.length };
}

/** What a move shows, picture by picture. */
function posed(c: Character, move: Move, fps: number, outfit?: string): DrawCommand[][] {
  const { loop, steps, count, rate } = timing(move, fps);
  const rig = new Rig(c.built.rig);
  if (outfit) rig.wear([outfit]);
  rig.dangleWeight = move.dangleWeight ?? 1;
  const per = Math.ceil(STEPS / rate);
  const before = loop && rig.data.dangles.length ? Math.ceil((SETTLE * rate) / steps) * steps : 0;
  const out: DrawCommand[][] = [];
  for (let i = 0; i <= (before + count - 1) * per; i++) {
    const frame = loop ? (i / per) % steps : i / per;
    rig.pose();
    // A hair late: a look that changes on this very picture has changed.
    applyClip(rig, move.clip, Math.min(frame / rate + 1e-6, move.clip.length), { pieces: true });
    rig.update(i === 0 ? 0 : 1 / rate / per, i === 0 ? "off" : "step");
    if (i % per === 0 && i / per >= before) out.push(drawList(rig, c.resolve));
  }
  return out;
}

/** The same text for the same picture. */
function keyOf(list: DrawCommand[]): string {
  return list
    .map((d) =>
      d.kind === "draw"
        ? [d.page, d.blend, d.color, d.dark, d.positions, d.uvs].join()
        : d.kind === "clip"
          ? `clip ${d.polygon.join()}`
          : d.kind,
    )
    .join("|");
}

/** A draw list as a picture cut to what it shows. One that shows nothing is a clear pixel. */
function draw(
  list: DrawCommand[],
  pages: Map<string, Bitmap>,
  scale: number,
  sharp: number,
): Frame & { image: Bitmap } {
  const b = drawBounds(list) ?? { x: 0, y: 0, width: 0, height: 0 };
  const left = Math.floor(b.x * scale);
  const top = Math.floor(-(b.y + b.height) * scale);
  const w = Math.max(1, Math.ceil((b.x + b.width) * scale) - left);
  const h = Math.max(1, Math.ceil(-b.y * scale) - top);
  const target = blank(w * sharp, h * sharp);
  const view = { x: (left + w / 2) / scale, y: -(top + h / 2) / scale, zoom: scale * sharp };
  rasterize(target, list, view, { pages });
  const whole = averaged(target, sharp);
  const [x, y, width, height] = opaqueBox(whole, 0) ?? [0, 0, 1, 1];
  const image = blank(width, height);
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * w + x) * 4;
    image.data.set(whole.data.subarray(from, from + width * 4), row * width * 4);
  }
  return { size: [width, height], at: [left + x, top + y], image: straight(image) };
}

/** `by` × `by` pixels as one (premultiplied). */
function averaged(img: Bitmap, by: number): Bitmap {
  if (by === 1) return img;
  const out = blank(img.width / by, img.height / by);
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      for (let k = 0; k < 4; k++) {
        let sum = 0;
        for (let i = 0; i < by * by; i++) {
          const from = (y * by + Math.floor(i / by)) * img.width + x * by + (i % by);
          sum += img.data[from * 4 + k] ?? 0;
        }
        out.data[(y * out.width + x) * 4 + k] = Math.round(sum / (by * by));
      }
    }
  }
  return out;
}

/** A painting made smaller: each pixel is the mean of what it covers, clear pixels without colour. */
function shrink(img: Bitmap, by: number): Bitmap {
  const out = blank(
    Math.max(1, Math.round(img.width * by)),
    Math.max(1, Math.round(img.height * by)),
  );
  const kx = img.width / out.width;
  const ky = img.height / out.height;
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const sum = [0, 0, 0, 0];
      for (let sy = Math.floor(y * ky); sy < Math.min(img.height, (y + 1) * ky); sy++) {
        const tall = Math.min(sy + 1, (y + 1) * ky) - Math.max(sy, y * ky);
        for (let sx = Math.floor(x * kx); sx < Math.min(img.width, (x + 1) * kx); sx++) {
          const from = (sy * img.width + sx) * 4;
          const a = img.data[from + 3] ?? 0;
          if (a === 0) continue;
          const part = tall * (Math.min(sx + 1, (x + 1) * kx) - Math.max(sx, x * kx)) * a;
          for (let k = 0; k < 3; k++) sum[k] = (sum[k] ?? 0) + (img.data[from + k] ?? 0) * part;
          sum[3] = (sum[3] ?? 0) + part;
        }
      }
      const alpha = sum[3] ?? 0;
      if (alpha === 0) continue;
      const to = (y * out.width + x) * 4;
      for (let k = 0; k < 3; k++) out.data[to + k] = Math.round((sum[k] ?? 0) / alpha);
      out.data[to + 3] = Math.round(alpha / (kx * ky));
    }
  }
  return out;
}
