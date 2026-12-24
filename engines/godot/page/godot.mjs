// The Godot that is installed on this PC: what version it is, its web player, and running it.
import { execFile, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { inflateRawSync } from "node:zlib";

/** Daichi says where it found it. Whoever starts these programs by hand has it on the PATH. */
const PROGRAM = process.env.DAICHI_ENGINE_PROGRAM || "godot";

/** Daichi shows this line in big, with a button to the page where Godot is downloaded. */
const missing = (/** @type {string} */ what) => new Error(`[daichi] missing: ${what}`);

const NOT_HERE =
  "Godot isn't on this PC. If you have it somewhere else, say where in Settings, under Project.";

/** `4.8.stable.official.6b1d9928d` is `4.8.stable`, the name of its folder of templates. */
export async function version() {
  const { stdout } = await promisify(execFile)(PROGRAM, ["--version"]).catch(() => {
    throw missing(NOT_HERE);
  });
  const said = stdout.trim().split("\n").at(-1) ?? "";
  const [, name, major, minor] =
    /^((\d+)\.(\d+)(?:\.\d+)?\.[a-z]+\d*(?:\.mono)?)\b/.exec(said) ?? [];
  if (!name) throw new Error(`${PROGRAM} doesn't say which Godot it is: ${said}`);
  if (Number(major) !== 4 || Number(minor) < 3)
    throw missing(`Daichi needs Godot 4.3 or newer. This PC has ${name}.`);
  return name;
}

/** Where Godot keeps what belongs to its editor. */
function editorFolder() {
  const beside = dirname(PROGRAM);
  if (existsSync(join(beside, "._sc_")) || existsSync(join(beside, "_sc_")))
    return join(beside, "editor_data");
  const home = homedir();
  if (platform() === "win32") return join(process.env.APPDATA ?? home, "Godot");
  if (platform() === "darwin") return join(home, "Library/Application Support/Godot");
  if (PROGRAM.includes("org.godotengine.Godot"))
    return join(home, ".var/app/org.godotengine.Godot/data/godot");
  return join(process.env.XDG_DATA_HOME || join(home, ".local/share"), "godot");
}

/**
 * Godot's web player: the one for debugging runs a project's files as they are.
 * @param {string} version
 * @param {{ threads: boolean, extensions: boolean }} wants
 * @param {"debug" | "release"} kind
 */
export function player(version, { threads, extensions }, kind = "debug") {
  const name = `web${extensions ? "_dlink" : ""}${threads ? "" : "_nothreads"}_${kind}.zip`;
  const file = join(editorFolder(), "export_templates", version, name);
  if (existsSync(file)) return file;
  throw missing(
    `Godot ${version} is here, but not its web export templates. In Godot, open Editor › Manage Export Templates and press Download and Install.`,
  );
}

/**
 * The files in a zip, by name.
 * @param {string} path
 */
export function unzipped(path) {
  const zip = readFileSync(path);
  const files = /** @type {Map<string, Buffer>} */ (new Map());
  let at = zip.readUInt32LE(zip.lastIndexOf(Buffer.from("PK\x05\x06")) + 16);
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const packed = zip.readUInt32LE(at + 20);
    const name = zip.readUInt16LE(at + 28);
    const from = zip.readUInt32LE(at + 42);
    const data = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28);
    const bytes = zip.subarray(data, data + packed);
    const key = zip.toString("utf8", at + 46, at + 46 + name);
    if (!key.endsWith("/"))
      files.set(key, zip.readUInt16LE(at + 10) ? inflateRawSync(bytes) : bytes);
    // Its extra field and its remark follow.
    at += 46 + name + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}

/**
 * Runs Godot without a window. What it printed is its answer: its exit code says little.
 * @param {string[]} args
 * @returns {Promise<string>}
 */
export function run(args) {
  return new Promise((done, fail) => {
    const godot = spawn(PROGRAM, ["--headless", ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let said = "";
    const hear = (/** @type {Buffer} */ part) => {
      said += part;
    };
    godot.stdout.on("data", hear);
    godot.stderr.on("data", hear);
    godot.on("error", () => fail(missing(NOT_HERE)));
    // biome-ignore lint/suspicious/noControlCharactersInRegex: that is what a terminal's colours are
    godot.on("close", () => done(said.replace(/\x1b\[[\d;]*m/g, "")));
  });
}

/** What a person must know of what Godot printed, in its own words. */
export const problems = (/** @type {string} */ said) =>
  said
    .split("\n")
    .filter((line) => /^(?:SCRIPT |USER )?ERROR:|^\s+at: |^Cannot export/.test(line))
    .slice(0, 20)
    .join("\n");
