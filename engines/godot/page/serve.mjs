// The game's page while Daichi has it open: `serve.mjs <port>`. Godot's web player for debugging runs
// the game's files as they are, so a change needs a new pack and no export.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join, relative } from "node:path";
// @ts-expect-error: in a game it stands beside the engine's folder
import { serveFolder } from "../../serve-folder.js";
import { textOf, words } from "../text.mjs";
import { ALONE, addons, contents } from "./contents.mjs";
import { canBeAPage, copied, GAME, HERE } from "./copy.mjs";
import { player, unzipped, version } from "./godot.mjs";
import { packed } from "./pack.mjs";
import { wants, webPreset } from "./preset.mjs";

const PAGE = join(HERE, "page");

/** @typedef {"plain" | "threads"} Player a folder of the page's with Godot's web player in it */

/**
 * Fills one of them. What is in it is another only when Godot is.
 * @param {Player} name
 * @param {string} zip
 */
function placePlayer(name, zip) {
  const folder = join(PAGE, name);
  const stamp = join(folder, "player.txt");
  const now = `${zip} ${statSync(zip).mtimeMs}`;
  if (existsSync(stamp) && readFileSync(stamp, "utf8") === now) return;
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  for (const [file, bytes] of unzipped(zip)) writeFileSync(join(folder, file), bytes);
  writeFileSync(stamp, now);
}

/**
 * Whoever reads the file meanwhile has the old one whole.
 * @param {string} name
 * @param {string | Buffer} bytes
 */
function place(name, bytes) {
  writeFileSync(join(PAGE, `${name}.new`), bytes);
  renameSync(join(PAGE, `${name}.new`), join(PAGE, name));
}

const SHELL = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, user-scalable=no, initial-scale=1.0">
<title>$GODOT_PROJECT_NAME</title>
<style>
html, body { margin: 0; overflow: hidden; background: black; touch-action: none; }
#canvas { display: block; outline: none; }
</style>
$GODOT_HEAD_INCLUDE
</head>
<body>
<canvas id="canvas"></canvas>
<script src="$GODOT_URL"></script>
<script>
const config = $GODOT_CONFIG;
// Our node in the game says a script's error with the lines it came through; Godot prints it too.
// Before Godot 4.5 there is only what it prints, warnings too, with where it was on a line below.
let say = console.error;
config.onPrintError = (...said) => {
  if (window.daichiHears) return;
  if (!/^ /.test(said[0])) say = /^(USER )?WARNING:/.test(said[0]) ? console.warn : console.error;
  say(...said);
};
const engine = new Engine(config);
engine.startGame().catch((error) => console.error(String(error)));
</script>
</body>
</html>
`;

/**
 * A page that starts the player in a folder of the page's: the game's own shell
 * (`html/custom_html_shell`), or the plain one.
 * @param {Player} player
 * @param {string} shell
 * @param {import("./preset.mjs").Preset} preset
 * @param {{ pack: number, libraries: Record<Player, string[]> }} has
 */
function page(player, shell, { options }, { pack, libraries }) {
  const option = (/** @type {keyof typeof options} */ name) =>
    words(options[name]) ?? options[name];
  const title = words(
    textOf(readFileSync(join(GAME, "project.godot"), "utf8"), "application", "config/name"),
  );
  /** @type {Record<string, string>} */
  const said = {
    $GODOT_PROJECT_NAME: title ?? "",
    $GODOT_HEAD_INCLUDE: words(options["html/head_include"]) ?? "",
    $GODOT_URL: `${player}/godot.js`,
    $GODOT_THREADS_ENABLED: options["variant/thread_support"],
    $GODOT_SPLASH_CLASSES: "show-image--false",
    $GODOT_SPLASH_COLOR: "#000000",
    $GODOT_SPLASH: "",
    $GODOT_CONFIG: JSON.stringify({
      args: [],
      canvasResizePolicy: Number(option("html/canvas_resize_policy")),
      executable: `${player}/godot`,
      experimentalVK: options["html/experimental_virtual_keyboard"] === "true",
      focusCanvas: options["html/focus_canvas_on_start"] === "true",
      mainPack: "game.pck",
      godotPoolSize: Number(options["threads/godot_pool_size"] ?? 4),
      emscriptenPoolSize: Number(options["threads/emscripten_pool_size"] ?? 8),
      fileSizes: {
        "game.pck": pack,
        [`${player}/godot.wasm`]: statSync(join(PAGE, player, "godot.wasm")).size,
      },
      gdextensionLibs: libraries[player].map((path) => basename(path)),
    }),
  };
  return shell.replace(/\$GODOT_[A-Z_]+/g, (name) => said[name] ?? name);
}

async function build() {
  const start = Date.now();
  const preset = webPreset();
  const { options } = preset;
  const { threads, extensions } = wants(preset);
  const godot = await version();
  const game = await copied("game", godot);
  const libraries = { plain: addons(game, false), threads: threads ? addons(game, true) : [] };
  const all = [...libraries.plain, ...libraries.threads];
  const kind = { extensions: extensions || all.length > 0 };
  placePlayer("plain", player(godot, { ...kind, threads: false }));
  if (threads) placePlayer("threads", player(godot, { ...kind, threads }));
  for (const path of all) copyFileSync(join(game.copy, path), join(PAGE, basename(path)));
  const bytes = Buffer.concat(packed(new Map(contents(game, preset))));
  place("game.pck", bytes);

  const has = { pack: bytes.length, libraries };
  const own = words(options["html/custom_html_shell"])?.replace(/^res:\/\//, "");
  const shell = own ? readFileSync(join(GAME, own), "utf8") : SHELL;
  const gamePage = (/** @type {Player} */ player, /** @type {string} */ script) =>
    page(player, shell, preset, has).replace(/<head[^>]*>/i, (head) => `${head}\n${script}`);
  place(
    "index.html",
    gamePage(threads ? "threads" : "plain", threads ? TO_ALONE + TO_PLAIN : TO_ALONE),
  );
  if (threads) place("plain.html", gamePage("plain", TO_ALONE));
  place("alone.cfg", ALONE);
  place(
    "alone.html",
    page("plain", SHELL, preset, has).replace(
      "engine.startGame()",
      'engine.preloadFile("alone.cfg", "override.cfg").then(() => engine.startGame())',
    ),
  );
  if (game.said) console.log(game.said);
  console.log(`[daichi] ready in ${Date.now() - start} ms (${(bytes.length / 1e6).toFixed(1)} MB)`);
}

// `async` keeps these two at their place: Daichi's server lets a page's other scripts wait for the link.
/** Daichi asks for a scene alone at the same address as for the game. */
const TO_ALONE = `<script async>if (/[?&]daichi=scene\\b/.test(location.search)) location.replace("alone.html" + location.search);</script>`;

/** A page inside another has no threads, so there the game runs without them. */
const TO_PLAIN = `<script async>if (!crossOriginIsolated) location.replace("plain.html" + location.search);</script>`;

// Without Godot, its player, or a game that can be a page, there is nothing to serve: Daichi shows why.
await version()
  .then((godot) => {
    canBeAPage();
    player(godot, wants(webPreset()));
  })
  .catch(({ message }) => {
    console.log(message);
    process.exit(1);
  });
/** A browser lets a page have threads only when nothing of another site can be in it. */
const ALONE_IN_ITS_PAGE = {
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-embedder-policy": "require-corp",
  "cross-origin-resource-policy": "cross-origin",
};
serveFolder({
  folder: relative(GAME, PAGE),
  port: Number(process.argv[2]),
  build,
  ...(wants(webPreset()).threads && { headers: ALONE_IN_ITS_PAGE }),
});
