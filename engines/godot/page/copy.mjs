// A copy of the game for Godot to work in, in `.daichi/local/godot/`. The game's own folder is only
// read, so whoever has it open in Godot's editor notices nothing.
import {
  constants,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { fields, sections, textOf, words } from "../text.mjs";
import { problems, run } from "./godot.mjs";

/** The game's folder: this file is in its `.daichi/local/kit/engine/page/`. */
export const GAME = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
export const HERE = join(GAME, ".daichi/local/godot");

/** What a build or another tool fills. */
const NOT_THE_GAMES = new Set(["build", "dist", "node_modules", "android", "target"]);
/** Files Godot runs as they are. A change in one needs no Godot, unless it changes what it is known by. */
const PLAIN = /\.(?:gd|tscn|tres|gdshader|gdshaderinc|json|txt|md|cfg|uid)$/;

/** @typedef {Map<string, import("node:fs").Stats>} Files by their path in the folder */

/**
 * The project's files, without hidden ones and folders Godot is told to leave alone.
 * @param {string} root
 * @returns {Files}
 */
function filesIn(root) {
  const found = new Map();
  const walk = (/** @type {string} */ dir) => {
    const entries = readdirSync(dir, { withFileTypes: true });
    if (dir !== root && entries.some((e) => e.name === ".gdignore")) return;
    for (const { name } of entries) {
      if (name.startsWith(".") || (dir === root && NOT_THE_GAMES.has(name))) continue;
      const path = join(dir, name);
      const now = statSync(path, { throwIfNoEntry: false });
      if (now?.isDirectory()) walk(path);
      else if (now) found.set(relative(root, path).split(sep).join("/"), now);
    }
  };
  if (existsSync(root)) walk(root);
  return found;
}

/**
 * Makes the copy hold the game's files, and nothing else but what Godot writes beside them.
 * @param {string} copy
 */
function mirror(copy) {
  const [want, have] = [filesIn(GAME), filesIn(copy)];
  for (const [file, { size, mtime }] of want) {
    const old = have.get(file);
    if (old?.size === size && Math.abs(old.mtimeMs - mtime.getTime()) < 2) continue;
    const to = join(copy, file);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(GAME, file), to, constants.COPYFILE_FICLONE);
    utimesSync(to, mtime, mtime);
  }
  // `hero.png.import` and `hero.gd.uid` stay as long as what they are about.
  for (const file of have.keys())
    if (!want.has(file) && !want.has(file.replace(/\.(?:import|uid)$/, "")))
      rmSync(join(copy, file));
  return want;
}

/**
 * What a file is known by in all of the project: a script's class, a scene's uid. Nothing for one
 * that only its own reader knows.
 * @param {string} file
 */
function knownBy(file) {
  const text = readFileSync(join(GAME, file), "utf8");
  if (file.endsWith(".uid")) return text.trim();
  if (file.endsWith(".gd"))
    return /^class_name\b/m.test(text)
      ? text.match(/^(?:class_name|extends|@tool|@icon|@abstract)\b.*/gm)?.join("\n")
      : undefined;
  if (/\.t(?:scn|res)$/.test(file)) return words(fields(sections(text)[1]?.tag ?? "").uid);
  return undefined;
}

/**
 * What Godot must have read of the project before it runs: when this is another, it reads again.
 * @param {Files} files
 * @param {string} version
 */
function toImport(files, version) {
  const settings = readFileSync(join(GAME, "project.godot"), "utf8");
  const read = sections(settings)
    .filter(({ tag }) => ["editor_plugins", "importer_defaults", "rendering"].includes(tag))
    .flatMap(({ values }) => values.map((v) => settings.slice(v.from, v.to)))
    .filter((line) => !line.startsWith("renderer/"));
  const known = [...files].flatMap(([file, { mtimeMs, size }]) => {
    const by = PLAIN.test(file) ? knownBy(file) : `${mtimeMs} ${size}`;
    return by ? [`${file}: ${by}`] : [];
  });
  return [version, ...read, ...known.sort()].join("\n");
}

/**
 * Brings the copy called `name` up to date. Godot runs only when it must read a picture, a class
 * name or the like.
 * @param {string} name
 * @param {string} version
 * @returns {Promise<{ copy: string, files: Files, said: string }>} where it is, the game's files in
 *   it, and what Godot complained about
 */
export async function copied(name, version) {
  const copy = join(HERE, name);
  const fresh = !existsSync(join(copy, ".godot"));
  const files = mirror(copy);
  const stamp = join(HERE, `${name}.txt`);
  const now = toImport(files, version);
  if (!fresh && existsSync(stamp) && readFileSync(stamp, "utf8") === now)
    return { copy, files, said: "" };
  // What Godot read of the game's own folder already needn't be read again.
  const theirs = join(GAME, ".godot/imported");
  if (fresh && existsSync(theirs))
    cpSync(theirs, join(copy, ".godot/imported"), {
      recursive: true,
      preserveTimestamps: true,
      mode: constants.COPYFILE_FICLONE,
    });
  console.log("[daichi] Godot reads the game's files");
  let said = await run(["--path", copy, "--import"]);
  // The first time it looks for pictures and fonts before it has read them: asked again, it says
  // what is really wrong.
  if (fresh && problems(said)) said = await run(["--path", copy, "--import"]);
  if (!existsSync(join(copy, ".godot/uid_cache.bin")))
    throw new Error(`Godot couldn't read this project.\n${problems(said) || said.slice(-2000)}`);
  writeFileSync(stamp, now);
  return { copy, files, said: problems(said) };
}

/** Says why there can be no page: no project here yet, or one in C#, which Godot can't put in a page. */
export function canBeAPage() {
  if (!existsSync(join(GAME, "project.godot")))
    throw new Error("[daichi] There is no Godot game in this folder yet: it has no project.godot.");
  const settings = readFileSync(join(GAME, "project.godot"), "utf8");
  if (/^config_version=[1-4]$/m.test(settings))
    throw new Error(
      "[daichi] This game was made with Godot 3, and Daichi shows games of Godot 4. Godot 4 can turn it into one: open the game in it once.",
    );
  if (textOf(settings, "application", "config/features")?.includes('"C#"'))
    throw new Error(
      "[daichi] This game is written in C#. Godot can put only games in GDScript in a web page, so Daichi can't show this one.",
    );
}
