/**
 * Daichi's own stage: a scene, actor or screen drawn from the game's files with the same code the
 * game uses, so it opens at once without the game's dev server. The query is the one the game's
 * page would get (`?daichi=scene&scene=…&daichiLink=…`) plus where the core is.
 *
 * This page has the files, the fonts and the size; the engine's own `stage.ts`
 * (`engines/<id>/stage.ts`) draws. The game's code never runs.
 */
import { readMode } from "@daichi/kit/messages";
import type { DrawStage } from "@daichi/kit/stage";
import { contentFromFiles, kitFontFiles } from "@daichi/runtime";
import type { StageContent } from "@/generated/StageContent";

/** The engines that can draw a file without the game, each loaded when a game needs it. */
const stages = import.meta.glob<DrawStage>("../../../../engines/*/stage.ts", { import: "draw" });

const q = new URLSearchParams(location.search);
const project = q.get("project") ?? "";
const core = (q.get("core") ?? location.origin).replace(/\/+$/, "");
const token = q.get("token") ?? "";
const DPR = Math.min(window.devicePixelRatio || 1, 2);

function fail(message: string): void {
  const el = document.getElementById("error");
  if (el) el.textContent = message;
}

async function rpc<T>(method: string, params: unknown): Promise<T> {
  const url = `${core}/rpc${token ? `?token=${encodeURIComponent(token)}` : ""}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ method, params }),
  });
  const body = (await res.json()) as { ok?: T; err?: { message: string } };
  if (body.err) throw new Error(body.err.message);
  return body.ok as T;
}

/** The project's folder as a URL that relative paths join onto (`…/ft/<token>/<project>/`). */
const files = `${core}/ft/${encodeURIComponent(token || "-")}/${encodeURIComponent(project)}/`;

/** Fonts the kit names with a file (`kit/fonts.json`) load before anything draws. */
async function loadFonts(list: { family: string; file: string }[]): Promise<void> {
  await Promise.all(
    list.map(({ family, file }) =>
      new FontFace(family, `url(${files}${file.replace(/^\/+/, "")})`).load().then(
        (f) => document.fonts.add(f),
        () => fail(`Font ${family} didn't load (${file})`),
      ),
    ),
  );
}

async function start(): Promise<void> {
  if (!project) return fail("No project");
  const mode = readMode(location.search);
  if (mode.mode === "off" || mode.mode === "game")
    return fail("The stage shows a scene, actor or screen");
  const got = await rpc<StageContent>("stage.content", { project });
  const stage = stages[`../../../../engines/${got.engine}/stage.ts`];
  if (!stage) return fail("This engine shows its files only in the running game");
  const content = contentFromFiles(
    got.files as Parameters<typeof contentFromFiles>[0],
    files + got.served,
  );
  await loadFonts(kitFontFiles(content));
  const parent = document.getElementById("stage") as HTMLElement;
  const size = () => [parent.clientWidth * DPR, parent.clientHeight * DPR] as const;
  const rigs = Object.fromEntries(
    got.rigs.map((path) => [path, () => fetch(files + path).then((res) => res.json())]),
  );
  const draw = await stage();
  const [width, height] = size();
  const resize = draw({ content, rigs, parent, width, height, pixelRatio: DPR });
  new ResizeObserver(() => {
    const [w, h] = size();
    if (w && h) resize(w, h);
  }).observe(parent);
}

start().catch((err: unknown) => fail(err instanceof Error ? err.message : String(err)));
