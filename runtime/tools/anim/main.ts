/**
 * The bundled animation tool Daichi's core runs under node (doc 19, Agent): one JSON request on
 * stdin, one JSON answer on stdout. It reads the character folder itself and writes PNGs and the
 * shipped rig where the request says; nothing else on disk is touched.
 *
 * Requests: `{ op: "render" | "pose" | "lint" | "measure" | "bake" | "parts" | "outfit" |
 * "track" | "skills" | "film" | "export" | "joint" | "import", dir, … }`, see `Request` below. `import`
 * turns a Spine rig the rig kit built (`rig/spine/`) into the character's files; `film` draws every
 * frame of a move at 1:1 on the body's canvas, for close-up review; `export` draws every move as
 * pictures, for engines that can't play the rig. Fitting, look sheets and the
 * scene plan run in the Rust builder (`crates/engine/src/rig/`).
 * `{ op: "parity", jobs }` runs TypeScript builder jobs for the Rust parity tests (`./parity.ts`).
 */
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { deflateSync, gunzipSync, inflateSync } from "node:zlib";
import { parseAtlas } from "../../src/rig/atlas";
import { type BodyFile, type BodyJoint, bodyImages, type Template } from "../../src/rig/body";
import type { Bitmap } from "../../src/rig/raster";
import { blank, rasterize, straight } from "../../src/rig/raster";
import { RigConverter } from "./convert";
import { type ExportOptions, exportCharacter } from "./export";
import { renderGraph } from "./graph";
import { deleteJoint, type Rigging, renameJoint } from "./joints";
import { type LagOptions, lagChains } from "./lag";
import { bakeMove, type MoveFile, scaleMove } from "./move";
import { outfitFromParts, outfitIssues } from "./outfit";
import { type ParityJob, parity } from "./parity";
import { decodePng, encodePng } from "./png";
import { type Profile, profileIssues } from "./profile";
import { framePictures } from "./sheet";
import { type SkillTable, skillMoves } from "./skills";
import type { Goals } from "./solve";
import { fromSpineJson } from "./spine-json";
import { characterNumbers, referenceNumbers } from "./target";
import {
  type AnimIssue,
  bakeForPacking,
  type CharacterInput,
  characterPartsGuide,
  lintFacts,
  loadCharacter,
  measureReference,
  type RenderMode,
  renderMove,
  renderPose,
} from "./tool";
import { type KeypointTrack, moveFromKeypoints, type TrackOptions } from "./track";

const zlib = {
  inflate: (d: Uint8Array) => new Uint8Array(inflateSync(d)),
  deflate: (d: Uint8Array) => new Uint8Array(deflateSync(d, { level: 9 })),
};

interface Base {
  /** The character folder (`.daichi/characters/<id>`), absolute. */
  dir: string;
  id: string;
  template: Template;
  /** Moves left out (their file doesn't match the schema; the caller reports why). */
  skip?: string[];
}

type Request =
  | (Base & {
      op: "render";
      move: string;
      mode: "poses" | "frames" | "sheet";
      frames?: [number, number];
      silhouette?: boolean;
      xray?: boolean;
      out: string;
    })
  | (Base & { op: "pose"; goals: Goals; from?: { move: string; frame?: number }; out: string })
  | (Base & { op: "lint"; move?: string; profile?: Profile })
  | (Base & { op: "measure"; reference: { json: string; rig: string; move: string } })
  | (Base & {
      op: "bake";
      out: string;
      /** Mix times from `mixes.json`, checked by the core. */
      mixes?: { from: string; to: string; duration: number }[];
    })
  | (Base & { op: "parts"; outfit?: string; out: string })
  | (Base & { op: "target"; reference: { json: string; rig: string } })
  | (Base & {
      op: "outfit";
      name: string;
      on?: Record<string, string>;
      tints?: Record<string, string>;
      dangles?: string[];
    })
  | (Base & { op: "track"; keypoints: string; options: TrackOptions })
  | (Base & { op: "skills"; table: string; library: MoveFile[] })
  | (Base & { op: "film"; move: string; out: string })
  /** `out` gets the pictures' pixels (straight RGBA), one after the other. */
  | (Base & { op: "export"; options: ExportOptions; out: string })
  | (Base & { op: "lag"; move: string; chains: string[]; options?: LagOptions })
  /** Renames (`to`) or deletes a joint everywhere; answers only the files that changed. */
  | (Base & { op: "joint"; name: string; to?: string })
  | (Base & {
      op: "graph";
      move: string;
      /** Another character's move to chart below (a demo added to the project, or any). */
      vs?: Base & { move: string };
      /** Charts side by side: [ours, theirs], chain numbers or joint names. */
      pairs?: [string, string][];
      out: string;
    })
  | { op: "import"; dir: string; id: string; spine: string; keepScene?: boolean };

/** A JSON file, gzipped or not (demo rigs come as `rig.json.gz`). */
const readJson = <T>(path: string): T =>
  JSON.parse(
    path.endsWith(".gz")
      ? gunzipSync(readFileSync(path)).toString("utf8")
      : readFileSync(path, "utf8"),
  ) as T;

function readInput(req: Base, needImages: boolean | Set<string>): CharacterInput {
  const body = readJson<BodyFile>(join(req.dir, "body.json"));
  const moves: MoveFile[] = [];
  let names: string[] = [];
  try {
    names = readdirSync(join(req.dir, "moves"))
      .filter((n) => n.endsWith(".move.json"))
      .sort();
  } catch {
    // no moves yet
  }
  for (const file of names) {
    if (req.skip?.includes(file.slice(0, -".move.json".length))) continue;
    try {
      const m = readJson<MoveFile>(join(req.dir, "moves", file));
      moves.push({ ...m, name: file.slice(0, -".move.json".length) });
    } catch {
      // unreadable moves are reported by the schema check
    }
  }
  const images = new Map<string, Bitmap>();
  if (needImages) {
    for (const rel of bodyImages(body)) {
      if (rel.includes("..")) continue;
      try {
        const bitmap = decodePng(readFileSync(join(req.dir, rel)), zlib);
        // When baking, validate with the same PNG decoder but keep only the path.
        if (needImages === true) images.set(rel, bitmap);
        else needImages.add(rel);
      } catch {
        // a missing part draws nothing; the Body tab shows it
      }
    }
  }
  return { id: req.id, body, template: req.template, moves, images };
}

/** A character-relative or absolute path. */
const inDir = (req: Base, path: string) => (isAbsolute(path) ? path : join(req.dir, path));

function writePng(path: string, img: Bitmap): number {
  const bytes = encodePng(straight(img), zlib);
  writeFileSync(path, bytes);
  return bytes.length;
}

/**
 * A Spine rig (`rig.json`, `rig.atlas`, its pages) into the character folder: `body.json`, `parts/`,
 * `scene.json` with `scene/pieces/`, and one move per animation. Moves already in `moves/` that the
 * rig doesn't make stay as they are.
 */
function importSpine(req: {
  dir: string;
  id: string;
  spine: string;
  keepScene?: boolean;
}): unknown {
  const json = readJson<Record<string, unknown>>(join(req.spine, "rig.json"));
  const atlas = parseAtlas(readFileSync(join(req.spine, "rig.atlas"), "utf8"));
  const pages = new Map<string, Bitmap>();
  for (const p of atlas.pages) {
    pages.set(p.name, decodePng(new Uint8Array(readFileSync(join(req.spine, p.name))), zlib));
  }
  // The kit builds on the painting's own canvas and says so in `skeleton`; keeping that frame keeps
  // the body on the painting, which stays as it is.
  const sk = (json.skeleton ?? {}) as Record<string, unknown>;
  const frame = ["x", "y", "width", "height"].every((k) => typeof sk[k] === "number")
    ? {
        x: sk.x as number,
        y: sk.y as number,
        width: sk.width as number,
        height: sk.height as number,
      }
    : undefined;
  const conv = new RigConverter(fromSpineJson(json, req.id), {
    resolve: (img) => atlas.regions.get(img),
    pages,
    base: [],
    ...(frame && frame.width > 0 && frame.height > 0 ? { frame } : {}),
  });
  // Joints the plan keeps from turning with their parent (feet that stay flat) stay that way; the
  // kit's rig has no moves, so nothing was baked around them.
  const bones = (json.bones ?? []) as { name?: string; inherit?: string }[];
  for (const j of conv.body.joints) {
    const inherit = bones.find((b) => b.name === j.name)?.inherit;
    if (inherit && inherit !== "normal") j.inherit = inherit as NonNullable<BodyJoint["inherit"]>;
  }
  // Looks added after the last build (a shut-eye head) stay on pieces that are still there.
  const bodyPath = join(req.dir, "body.json");
  const before = existsSync(bodyPath) ? readJson<BodyFile>(bodyPath) : null;
  const kept = new Map<string, Uint8Array>();
  for (const p of conv.body.pieces) {
    const old = before?.pieces.find((o) => o.name === p.name);
    if (!old?.looks) continue;
    const looks = Object.entries(old.looks).filter(
      ([, img]) => img !== p.image && !img.includes("..") && existsSync(join(req.dir, img)),
    );
    if (!looks.length) continue;
    p.looks = { ...p.looks, ...Object.fromEntries(looks) };
    if (old.rules) p.rules = old.rules;
    for (const [, img] of looks) kept.set(img, readFileSync(join(req.dir, img)));
  }
  // Built from the scene's own pieces: the scene and its pictures stay as they are.
  for (const old of req.keepScene ? ["parts"] : ["parts", join("scene", "pieces")]) {
    rmSync(join(req.dir, old), { recursive: true, force: true });
  }
  for (const [img, bytes] of kept) {
    mkdirSync(dirname(join(req.dir, img)), { recursive: true });
    writeFileSync(join(req.dir, img), bytes);
  }
  mkdirSync(join(req.dir, "moves"), { recursive: true });
  writeFileSync(bodyPath, JSON.stringify(conv.body, null, 1));
  let parts = 0;
  for (const [rel, bm] of conv.parts()) {
    const file = join(req.dir, rel);
    if (rel === "master.png" && existsSync(file)) continue;
    if (req.keepScene && rel.startsWith("scene/")) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, encodePng(bm, zlib));
    parts++;
  }
  const scenePath = join(req.dir, "scene.json");
  if (conv.scene && !req.keepScene) {
    const old = existsSync(scenePath)
      ? readJson<{ comments?: unknown[]; masters?: unknown[] }>(scenePath)
      : {};
    const masters = old.masters?.length ? { masters: old.masters } : {};
    writeFileSync(
      scenePath,
      JSON.stringify({ ...conv.scene, ...masters, comments: old.comments ?? [] }, null, 1),
    );
  }
  const moves: string[] = [];
  for (const clip of conv.clipNames) {
    const m = conv.move(clip);
    if (!m || m.name === "still") continue;
    writeFileSync(join(req.dir, "moves", `${m.name}.move.json`), JSON.stringify(m, null, 1));
    moves.push(m.name);
  }
  return {
    joints: conv.body.joints.length,
    pieces: conv.body.pieces.length,
    parts,
    moves,
    notes: conv.notes,
  };
}

function handle(req: Request): unknown {
  switch (req.op) {
    case "render": {
      const c = loadCharacter(readInput(req, true));
      const mode: RenderMode =
        req.mode === "frames"
          ? { frames: req.frames ?? [0, 12] }
          : req.mode === "sheet"
            ? { sheet: true }
            : { poses: true };
      const r = renderMove(c, req.move, mode, {
        silhouette: req.silhouette ?? false,
        xray: req.xray ?? false,
      });
      writePng(req.out, r.image);
      return {
        out: req.out,
        width: r.image.width,
        height: r.image.height,
        cells: r.cells,
        notes: r.notes,
      };
    }
    case "joint": {
      const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
      const scenePath = join(req.dir, "scene.json");
      const movesDir = join(req.dir, "moves");
      const moves: Record<string, MoveFile> = {};
      for (const f of existsSync(movesDir) ? readdirSync(movesDir) : [])
        if (f.endsWith(".move.json"))
          moves[f.slice(0, -".move.json".length)] = read(join(movesDir, f));
      const r: Rigging = {
        body: read(join(req.dir, "body.json")),
        scene: existsSync(scenePath) ? read(scenePath) : null,
        moves,
      };
      const out = req.to
        ? renameJoint(r, req.name, req.to, req.template)
        : deleteJoint(r, req.name, req.template);
      if (typeof out === "string") throw new Error(out);
      return {
        body: out.body === r.body ? null : out.body,
        scene: out.scene === r.scene ? null : out.scene,
        moves: Object.fromEntries(Object.entries(out.moves).filter(([k, m]) => m !== moves[k])),
      };
    }
    case "lag": {
      const c = loadCharacter(readInput(req, false));
      return { results: lagChains(c, req.move, req.chains, req.options ?? {}) };
    }
    case "graph": {
      const ours = loadCharacter(readInput(req, true));
      const vs = req.vs
        ? { character: loadCharacter(readInput(req.vs, true)), move: req.vs.move }
        : undefined;
      const r = renderGraph({ character: ours, move: req.move }, vs, req.pairs ?? []);
      writePng(req.out, r.image);
      return {
        out: req.out,
        width: r.image.width,
        height: r.image.height,
        cells: r.lines,
        notes: [],
      };
    }
    case "pose": {
      const c = loadCharacter(readInput(req, true));
      const r = renderPose(c, req.goals, req.from);
      writePng(req.out, r.image);
      return {
        out: req.out,
        width: r.image.width,
        height: r.image.height,
        cells: r.cells,
        notes: r.notes,
      };
    }
    case "lint": {
      // The player's part of the checks; the Rust side (`rig::lint`) judges.
      const c = loadCharacter(readInput(req, !req.move));
      const facts = lintFacts(c, req.move);
      let profile: AnimIssue[] = [];
      if (req.profile) {
        const moves = req.move ? c.input.moves.filter((m) => m.name === req.move) : c.input.moves;
        const extra = profileIssues(req.profile, moves);
        // One move: only that move's lines (not the set's missing actions).
        profile = req.move ? extra.filter((i) => i.move === req.move) : extra;
      }
      return { ...facts, profile };
    }
    case "track": {
      const c = loadCharacter(readInput(req, false));
      const track = readJson<KeypointTrack>(inDir(req, req.keypoints));
      return moveFromKeypoints(c.poser, track, req.options);
    }
    case "skills": {
      const c = loadCharacter(readInput(req, false));
      const table = readJson<SkillTable>(inDir(req, req.table));
      const k = c.built.height / (req.template.unit || 100);
      const base = (name: string) => {
        const own = c.input.moves.find((m) => m.name === name);
        if (own) return own;
        const lib = req.library.find((m) => m.name === name);
        return lib ? scaleMove(lib, k) : undefined;
      };
      return skillMoves(table, base);
    }
    case "measure": {
      // Our moves are measured by the Rust builder (`rig::measure`); here only a reference rig's
      // move, which takes the Spine reader.
      return measureReference(readJson(req.reference.json), req.reference.rig, req.reference.move);
    }
    case "target": {
      const c = loadCharacter(readInput(req, false));
      const ref = fromSpineJson(readJson(req.reference.json), req.reference.rig);
      return { ours: characterNumbers(c), reference: referenceNumbers(ref) };
    }
    case "parts": {
      const c = loadCharacter(readInput(req, true));
      const r = characterPartsGuide(c, req.outfit);
      writePng(req.out, r.image);
      return {
        out: req.out,
        width: r.image.width,
        height: r.image.height,
        cells: r.cells,
        notes: [],
      };
    }
    case "outfit": {
      const input = readInput(req, true);
      const files = new Map<string, Bitmap>();
      const rel = `parts/${req.name}`;
      let names: string[] = [];
      try {
        names = readdirSync(join(req.dir, rel)).filter((n) => n.toLowerCase().endsWith(".png"));
      } catch {
        throw new Error(`no folder ${rel}/ yet: draw the outfit's parts there first`);
      }
      for (const n of names.sort()) {
        try {
          files.set(
            `${rel}/${n}`,
            decodePng(new Uint8Array(readFileSync(join(req.dir, rel, n))), zlib),
          );
        } catch {
          // unreadable PNGs are reported as missing images
        }
      }
      if (files.size === 0) throw new Error(`${rel}/ has no PNG parts yet`);
      const r = outfitFromParts(
        input.body,
        req.name,
        files,
        {
          ...(req.on ? { on: req.on } : {}),
          ...(req.tints ? { tints: req.tints } : {}),
          ...(req.dangles ? { dangles: req.dangles } : {}),
        },
        input.images,
      );
      const images = new Map([...input.images, ...files]);
      const c = loadCharacter({ ...input, body: r.body, images });
      const issues = outfitIssues(r.body, c.built, images, input.moves).filter(
        (i) => i.outfit === req.name,
      );
      return { body: r.body, notes: r.notes, issues };
    }
    case "film": {
      const c = loadCharacter(readInput(req, true));
      const move = c.input.moves.find((m) => m.name === req.move);
      if (!move) throw new Error(`no move ${req.move}`);
      const baked = bakeMove(c.poser, move);
      const all = Array.from({ length: baked.frames + 1 }, (_, i) => i);
      const pics = framePictures(c.built, c.poser, baked, all, c.resolve);
      const { canvas, origin } = c.input.body;
      if (!canvas || !origin) throw new Error("the body has no canvas and origin to film on");
      const [w, h] = canvas;
      const [ox, oy] = origin;
      rmSync(req.out, { recursive: true, force: true });
      mkdirSync(req.out, { recursive: true });
      // canvas pixel (x, y) lands on image pixel (x, y): the view centre in body space (y up, origin at the feet)
      const view = { x: w / 2 - ox, y: oy - h / 2, zoom: 1 };
      for (const f of all) {
        const pic = pics.get(f);
        if (!pic) continue;
        const target = blank(w, h, [0.11, 0.12, 0.15, 1]);
        rasterize(target, pic.list, view, { pages: c.pages });
        writeFileSync(join(req.out, `f${String(f).padStart(4, "0")}.png`), encodePng(target, zlib));
      }
      return { out: req.out, frames: all.length, width: w, height: h };
    }
    case "export": {
      const c = loadCharacter(readInput(req, true));
      const file = openSync(req.out, "w");
      const made = exportCharacter(c, req.options, (picture) => writeSync(file, picture.data));
      closeSync(file);
      return made;
    }
    case "bake": {
      const available = new Set<string>();
      const c = loadCharacter(readInput(req, available));
      const r = bakeForPacking(c, available);
      // The Rust builder packs the page and puts the atlas where the marker is.
      const rig = {
        ...r.rig,
        ...(req.mixes?.length ? { mixes: req.mixes } : {}),
        atlas: "@daichi-atlas@",
      };
      const text = `${JSON.stringify(rig)}\n`;
      writeFileSync(req.out, text);
      return {
        out: req.out,
        bytes: Buffer.byteLength(text),
        images: r.images,
        moves: Object.keys(rig.moves),
        failed: r.failed,
      };
    }
  }
}

const chunks: Buffer[] = [];
process.stdin.on("data", (chunk: Buffer) => chunks.push(chunk));
process.stdin.on("end", () => {
  try {
    const req = JSON.parse(Buffer.concat(chunks).toString("utf8")) as
      | Request
      | { op: "parity"; jobs: ParityJob[] };
    const out =
      req.op === "parity" ? parity(req.jobs) : req.op === "import" ? importSpine(req) : handle(req);
    process.stdout.write(JSON.stringify(out));
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  }
});
