// The game as players get it, in `build/web`: Godot's own release, with nothing of Daichi in it.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { words } from "../text.mjs";
import { canBeAPage, copied, GAME, HERE } from "./copy.mjs";
import { player, problems, run, version } from "./godot.mjs";
import { presetFile, wants, webPreset } from "./preset.mjs";

async function release() {
  canBeAPage();
  const godot = await version();
  const preset = webPreset();
  player(godot, wants(preset), "release");
  const { copy, said } = await copied("release", godot);
  // Godot can release only by a preset, and the game's own folder isn't ours to write in.
  writeFileSync(join(copy, "export_presets.cfg"), presetFile(preset));
  const made = join(HERE, "released");
  rmSync(made, { recursive: true, force: true });
  mkdirSync(made, { recursive: true });
  const name = words(preset.facts.name) ?? "Web";
  const heard = await run(["--path", copy, "--export-release", name, join(made, "index.html")]);
  const complaints = [said, problems(heard)].filter(Boolean).join("\n");
  if (!existsSync(join(made, "index.pck")) || !existsSync(join(made, "index.wasm")))
    throw new Error(`Godot couldn't make the release.\n${complaints || heard.slice(-2000)}`);
  if (complaints) console.log(complaints);

  const build = join(GAME, "build");
  mkdirSync(build, { recursive: true });
  // Neither Godot nor git reads what is made here.
  if (!existsSync(join(build, ".gdignore"))) writeFileSync(join(build, ".gdignore"), "");
  if (!existsSync(join(build, ".gitignore"))) writeFileSync(join(build, ".gitignore"), "*\n");
  const web = join(build, "web");
  rmSync(web, { recursive: true, force: true });
  cpSync(made, web, { recursive: true });
  const size = readdirSync(web).reduce(
    (all, file) => all + readFileSync(join(web, file)).length,
    0,
  );
  console.log(`The game is in build/web (${(size / 1e6).toFixed(1)} MB).`);
  if (wants(preset).threads)
    console.log(
      "Its Web preset asks for threads: it starts only where the web server sends the headers Cross-Origin-Opener-Policy: same-origin and Cross-Origin-Embedder-Policy: require-corp.",
    );
}

await release().catch(({ message }) => {
  console.error(message.replace("[daichi] ", ""));
  process.exit(1);
});
