// What a pack of the game holds, in Godot's own words: what a release would have, as the files are.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sections, textOf, withValues, words } from "../text.mjs";
import { GAME } from "./copy.mjs";
import { matches } from "./preset.mjs";

/** Godot's own text formats, besides JSON, which a preset must ask for. */
const GODOTS = /\.(?:gd|tscn|tres|gdshader|gdshaderinc|gdextension)$/;
/** Our side of the link in the running game, at the same place in the pack as on disk. */
const HOST = join(dirname(fileURLToPath(import.meta.url)), "../host");
const HOST_IN_PACK = ".daichi/local/kit/engine/host";

/** What each `.import` file says, as long as it is the same file. */
const read = /** @type {Map<string, { time: number, by: string | undefined, made: string[] }>} */ (
  new Map()
);

/**
 * How Godot keeps a file it reads into a format of its own: with which reader, and where.
 * @param {string} copy
 * @param {string} file
 */
function imported(copy, file) {
  const path = join(copy, `${file}.import`);
  const now = statSync(path, { throwIfNoEntry: false });
  if (!now) return undefined;
  const known = read.get(path);
  if (known?.time === now.mtimeMs) return known;
  const text = readFileSync(path, "utf8");
  const made = `${textOf(text, "deps", "dest_files") ?? ""} ${textOf(text, "deps", "files") ?? ""}`;
  const found = {
    time: now.mtimeMs,
    by: words(textOf(text, "remap", "importer")),
    made: [...new Set([...made.matchAll(/"res:\/\/([^"]+)"/g)].map(([, to = ""]) => to))],
  };
  read.set(path, found);
  return found;
}

/**
 * Binary files of Godot's own (`.mesh`, `.res`, `.lmbake`…): its list of the project knows them.
 * @param {string} copy
 */
function binaries(copy) {
  const editor = join(copy, ".godot/editor");
  const list = readdirSync(editor).find((name) => /^filesystem_cache\d+$/.test(name));
  const found = new Set();
  let folder = "";
  for (const line of list ? readFileSync(join(editor, list), "utf8").split("\n") : []) {
    const [first, second] = line.split("::");
    if (first === "") folder = second?.replace(/^res:\/\//, "") ?? "";
    else if (second && !["TextFile", "OtherFile"].includes(second)) found.add(folder + first);
  }
  return found;
}

/** The text of `project.godot` in the pack: our node starts with the game, before its first scene. */
function settings() {
  const text = readFileSync(join(GAME, "project.godot"), "utf8");
  const host = `\n\nDaichiHost="*res://${HOST_IN_PACK}/host.gd"`;
  const all = sections(text);
  const autoload = all.find(({ tag }) => tag === "autoload");
  if (!autoload) return `${text.trimEnd()}\n\n[autoload]${host}\n`;
  const at = autoload.from + "[autoload]".length;
  return `${text.slice(0, at)}${host}${text.slice(at)}`;
}

/** Settings for a page that shows one scene file instead of the game. */
export const ALONE = withValues("", "application", {
  "run/main_scene": `"res://${HOST_IN_PACK}/alone.tscn"`,
  "boot_splash/show_image": "false",
});

/**
 * The game's scripts for Scenarios and Actions, and ours, under the paths they have on disk.
 * @returns {Generator<[path: string, bytes: Buffer]>}
 */
function* daichis() {
  for (const name of readdirSync(HOST))
    yield [`${HOST_IN_PACK}/${name}`, readFileSync(join(HOST, name))];
  for (const dir of ["scenarios", "actions"]) {
    const from = join(GAME, ".daichi", dir);
    for (const name of existsSync(from)
      ? readdirSync(from, { recursive: true, encoding: "utf8" })
      : [])
      if (/\.(?:gd|tscn|tres)$/.test(name))
        yield [`.daichi/${dir}/${name.replaceAll("\\", "/")}`, readFileSync(join(from, name))];
  }
}

/**
 * Everything of the game a pack holds, by path.
 * @param {{ copy: string, files: import("./copy.mjs").Files }} game
 * @param {{ facts: Record<string, string> }} preset
 * @returns {Generator<[path: string, bytes: Buffer]>}
 */
export function* contents({ copy, files }, { facts }) {
  const [asked, unwanted] = [matches(facts.include_filter), matches(facts.exclude_filter)];
  const known = binaries(copy);
  const bytes = (/** @type {string} */ path) => readFileSync(join(copy, path));
  for (const file of files.keys()) {
    if (file === "project.godot" || file.endsWith(".import") || unwanted(file)) continue;
    const from = imported(copy, file);
    if (from && from.by !== "keep" && from.by !== "skip") {
      yield [`${file}.import`, bytes(`${file}.import`)];
      for (const path of from.made) if (existsSync(join(copy, path))) yield [path, bytes(path)];
    } else if (
      from?.by === "keep" ||
      (!from && (GODOTS.test(file) || known.has(file) || asked(file)))
    )
      yield [file, bytes(file)];
  }
  // The window's icon and the first picture are read as they are, before anything else.
  const text = settings();
  for (const name of ["config/icon", "boot_splash/image"]) {
    const path = words(textOf(text, "application", name))?.replace(/^res:\/\//, "");
    if (path && files.has(path)) yield [path, bytes(path)];
  }
  for (const name of ["global_script_class_cache.cfg", "uid_cache.bin", "extension_list.cfg"])
    if (existsSync(join(copy, ".godot", name))) yield [`.godot/${name}`, bytes(`.godot/${name}`)];
  yield* daichis();
  yield ["project.godot", Buffer.from(text)];
}

/**
 * The files of native add-ons (GDExtension) that a page loads, from the project's folder: the ones
 * for the web without anything this page isn't.
 * @param {{ copy: string, files: import("./copy.mjs").Files }} game
 * @param {boolean} threads
 */
export function addons({ copy, files }, threads) {
  const here = new Set([
    "web",
    "debug",
    "template_debug",
    "wasm32",
    "single",
    threads ? "threads" : "nothreads",
  ]);
  const found = [];
  for (const file of files.keys()) {
    if (!file.endsWith(".gdextension")) continue;
    const text = readFileSync(join(copy, file), "utf8");
    const all = sections(text).find(({ tag }) => tag === "libraries")?.values ?? [];
    const fits = all
      .filter(
        ({ name }) =>
          name.split(".").includes("web") && name.split(".").every((part) => here.has(part)),
      )
      .sort((a, b) => b.name.length - a.name.length)
      .map((v) => words(text.slice(v.value, v.to)) ?? "");
    if (fits[0] === undefined) {
      console.log(
        `[daichi] ${file} has no version for web pages, so what it adds isn't in this one`,
      );
      continue;
    }
    const path = fits[0].startsWith("res://") ? fits[0].slice(6) : join(dirname(file), fits[0]);
    found.push(path.replaceAll("\\", "/"));
  }
  return found;
}
