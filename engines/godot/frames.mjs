// Makes Godot's own animations, `<id>.frames.tres`, of a character's `<id>.sheet.json`:
// `node frames.mjs characters/<id>.sheet.json`. Daichi runs it whenever that file was written, and
// when it was taken out of the game: then the animations go too.
//
// The `.tres` is a SpriteFrames for an AnimatedSprite2D, whose node is then where the feet are:
//   $Sprite.sprite_frames = load("res://characters/hero.frames.tres")
//   $Sprite.play("walk")          # in an outfit: $Sprite.play("walk--armour")
// SpriteFrames knows no beats, so they are in its metadata. To act on them (`play` itself changes no
// frame: call _on_frame() after it when a beat on the very first one matters):
//   func _ready() -> void: $Sprite.frame_changed.connect(_on_frame)
//   func _on_frame() -> void:
//       var beats: Dictionary = $Sprite.sprite_frames.get_meta("beats", {})
//       for beat in beats.get($Sprite.animation.get_slice("--", 0), []):
//           if beat.frame == $Sprite.frame: print(beat.kind, " ", beat.value)
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @typedef {[page: number, x: number, y: number, width: number, height: number, left: number,
 *   top: number]} Frame `left` and `top` are from the feet to its corner, y down
 * @typedef {{ fps: number, loop: boolean, frames: number[], beats: object[] }} Move
 * @typedef {{ id: string, pages: { image: string }[], frames: Frame[],
 *   moves: Record<string, Move>, outfits: Record<string, Record<string, number[]>> }} Sheet
 */

/** Text, numbers, lists and objects are written in Godot as in JSON. */
const godot = JSON.stringify;

/**
 * @param {Sheet} sheet
 * @param {string} folder where its pages are, as the game loads them: `res://characters/`
 */
export function spriteFrames(sheet, folder) {
  // Every picture gets the same size, with the feet in its middle: that is where the node is, also
  // when it is flipped, and when a later export has larger pictures. This is half of that size.
  let [wide, tall] = [0, 0];
  for (const [, , , w, h, left, top] of sheet.frames) {
    wide = Math.max(wide, -left, left + w);
    tall = Math.max(tall, -top, top + h);
  }
  /** @type {string[]} */
  const pictures = [];
  // A picture is named after the first animation that shows it, so a change to one move leaves the
  // names of the others.
  /** @type {Map<number, string>} */
  const names = new Map();
  /** @type {string[]} */
  const animations = [];
  /** @param {string} name @param {Move} move @param {number[]} frames */
  const animation = (name, { fps, loop }, frames) => {
    const shown = frames.map((frame, i) => {
      if (!names.has(frame)) {
        // Letters, digits and _ only, and different for different names.
        const id = `${name.replaceAll("-", "__").replaceAll(".", "___")}_${i}`;
        const [page, x, y, w, h, left, top] = /** @type {Frame} */ (sheet.frames[frame]);
        const margin = [wide + left, tall + top, 2 * wide - w, 2 * tall - h];
        names.set(frame, id);
        pictures.push(`[sub_resource type="AtlasTexture" id="${id}"]
atlas = ExtResource("${page + 1}")
region = Rect2(${[x, y, w, h].join(", ")})
margin = Rect2(${margin.join(", ")})
`);
      }
      return `{"duration": 1.0, "texture": SubResource("${names.get(frame)}")}`;
    });
    animations.push(`{
"frames": [${shown.join(", ")}],
"loop": ${loop},
"name": &${godot(name)},
"speed": ${Number.isInteger(fps) ? fps.toFixed(1) : fps}
}`);
  };
  for (const [name, move] of Object.entries(sheet.moves)) {
    animation(name, move, move.frames);
    for (const [outfit, moves] of Object.entries(sheet.outfits))
      animation(`${name}--${outfit}`, move, moves[name] ?? []);
  }
  const beats = Object.entries(sheet.moves)
    .filter(([, move]) => move.beats.length)
    .map(([name, move]) => `${godot(name)}: ${godot(move.beats)}`);
  const pages = sheet.pages.map(
    ({ image }, i) =>
      `[ext_resource type="Texture2D" path=${godot(folder + image)} id="${i + 1}"]\n`,
  );
  return `[gd_resource type="SpriteFrames" load_steps=${pages.length + pictures.length + 1} format=3]

${pages.join("")}
${pictures.join("\n")}
[resource]
animations = [${animations.join(", ")}]
metadata/beats = {${beats.length ? `\n${beats.join(",\n")}\n` : ""}}
metadata/made_by = ${godot(`Daichi, from ${sheet.id}.sheet.json: edit the character there`)}
`;
}

/**
 * The folder with `project.godot` above a file: what `res://` is.
 * @param {string} folder
 * @returns {string}
 */
function project(folder) {
  if (existsSync(join(folder, "project.godot"))) return folder;
  const above = dirname(folder);
  if (above === folder) throw new Error("There is no project.godot above the character's file.");
  return project(above);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = resolve(process.argv[2] ?? "");
  const out = file.replace(/\.sheet\.json$/, ".frames.tres");
  if (existsSync(file)) {
    const folder = dirname(file);
    const inside = relative(project(folder), folder).replaceAll("\\", "/");
    const sheet = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(`${out}.new`, spriteFrames(sheet, `res://${inside && `${inside}/`}`));
    renameSync(`${out}.new`, out);
  } else if (out !== file) rmSync(out, { force: true });
}
