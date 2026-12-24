/**
 * Dev only (doc 25 Part A): which line of game code made each object (`src/scenes/Level.ts:2:14`),
 * so Daichi can select code-made objects, show their site and edit its literals. Recorded from the
 * stack when an object is added to a scene and mapped through the dev server's source map once
 * per call site. Only installed when the live link is on; never in production.
 */
import { names } from "@daichi/kit/names";
import type Phaser from "phaser";

/** One line of the game's code that makes objects. */
interface Site {
  /** `src/scenes/Level.ts:2:14` once the source map is read; until then the served position. */
  at: string;
}

const sites = new Map<string, Site>();
const objects = new WeakMap<object, Site>();
const codeIds = new WeakMap<object, string>();
let nextId = 0;

interface Frame {
  /** The served URL without its query (`http://localhost:5173/src/scenes/Level.ts`). */
  url: string;
  line: number;
  col: number;
}

/** The first stack frame in the game's own source (not Phaser, not Daichi's copy). */
function gameFrame(stack: string | undefined): Frame | undefined {
  for (const line of (stack ?? "").split("\n")) {
    const m = /((?:https?:\/\/[^/\s]+)?\/[^\s?)]+?)(?:\?[^:\s)]*)?:(\d+):(\d+)\)?\s*$/.exec(line);
    if (!m) continue;
    const url = m[1] ?? "";
    if (/node_modules|\/\.vite\/|\/@vite\/|\/@id\/|\/\.daichi\/local\//.test(url)) continue;
    if (!names.served(url)) continue;
    return { url, line: Number(m[2]), col: Number(m[3]) };
  }
  return undefined;
}

// --- source maps -------------------------------------------------------------------------------

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_INDEX = new Map([...B64].map((c, i) => [c, i]));

/** Decodes a source map's `mappings` into per-line segments `[genCol, src, line, col]`. */
function decodeMappings(mappings: string): number[][][] {
  const lines: number[][][] = [];
  let src = 0;
  let srcLine = 0;
  let srcCol = 0;
  for (const text of mappings.split(";")) {
    const segs: number[][] = [];
    let genCol = 0;
    for (const seg of text.split(",")) {
      if (!seg) continue;
      const vals: number[] = [];
      let value = 0;
      let shift = 0;
      for (const c of seg) {
        const d = B64_INDEX.get(c) ?? 0;
        value += (d & 31) << shift;
        if (d & 32) {
          shift += 5;
        } else {
          vals.push(value & 1 ? -(value >>> 1) : value >>> 1);
          value = 0;
          shift = 0;
        }
      }
      genCol += vals[0] ?? 0;
      if (vals.length >= 4) {
        src += vals[1] ?? 0;
        srcLine += vals[2] ?? 0;
        srcCol += vals[3] ?? 0;
        segs.push([genCol, src, srcLine, srcCol]);
      }
    }
    lines.push(segs);
  }
  return lines;
}

/** The original 1-based `[line, col]` for a 1-based generated position, if mapped. */
function mapPosition(lines: number[][][], line: number, col: number): [number, number] | undefined {
  const segs = lines[line - 1];
  if (!segs || segs.length === 0) return undefined;
  let best: number[] | undefined;
  for (const s of segs) {
    if ((s[0] ?? 0) <= col - 1) best = s;
    else break;
  }
  best ??= segs[0];
  return best ? [(best[2] ?? 0) + 1, (best[3] ?? 0) + 1] : undefined;
}

/** The inline source map Vite appends to a served module. */
function inlineMap(code: string): { mappings: string } | undefined {
  const m =
    /\/\/[#@] sourceMappingURL=data:application\/json;(?:charset=[^;,]+;)?base64,([A-Za-z0-9+/=]+)\s*$/.exec(
      code,
    );
  if (!m?.[1]) return undefined;
  try {
    const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
    const map = JSON.parse(new TextDecoder().decode(bytes)) as { mappings?: unknown };
    return typeof map.mappings === "string" ? { mappings: map.mappings } : undefined;
  } catch {
    return undefined;
  }
}

const maps = new Map<string, Promise<number[][][] | undefined>>();

function mapFor(url: string): Promise<number[][][] | undefined> {
  let p = maps.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.text() : ""))
      .then((code) => {
        const map = inlineMap(code);
        return map ? decodeMappings(map.mappings) : undefined;
      })
      .catch(() => undefined);
    maps.set(url, p);
  }
  return p;
}

function resolve(site: Site, f: Frame): void {
  void mapFor(f.url).then((lines) => {
    // Without a map (plain JS served as is) the served position is the source position.
    const pos = lines && mapPosition(lines, f.line, f.col);
    if (pos) site.at = `${names.served(f.url)}:${pos[0]}:${pos[1]}`;
  });
}

// --- recording ---------------------------------------------------------------------------------

/** The stack here, deep enough to get past Phaser's own frames. */
function deepStack(): string | undefined {
  // V8's knob (Chrome, Electron); other engines ignore it.
  const v8 = Error as { stackTraceLimit?: number | undefined };
  const limit = v8.stackTraceLimit;
  v8.stackTraceLimit = 40;
  const stack = new Error().stack;
  v8.stackTraceLimit = limit;
  return stack;
}

/** The line that is making an object now. */
function siteNow(): Site | undefined {
  // Phaser's own frames (event emitter, display list, factory) come first.
  const f = gameFrame(deepStack());
  if (!f) return undefined;
  const at = `${names.served(f.url)}:${f.line}:${f.col}`;
  let site = sites.get(at);
  if (!site) {
    site = { at };
    sites.set(at, site);
    resolve(site, f);
  }
  return site;
}

/** Notes where each object added to `scene` was made. */
export function watchSites(scene: Phaser.Scene): void {
  scene.sys.events.on("addedtoscene", (go: Phaser.GameObjects.GameObject) => {
    if (objects.has(go) || go.getData?.("daichi:name") !== undefined) return;
    const site = siteNow();
    if (site) objects.set(go, site);
  });
}

/** The line that made an object (`src/scenes/Level.ts:2:14`), if the game's code did. */
export function siteOf(go: object): string | undefined {
  return objects.get(go)?.at;
}

/** A code-made object's id in the list, stable for the page's life. */
export function codeId(go: object, sceneKey: string): string {
  let id = codeIds.get(go);
  if (!id) {
    id = `code:${sceneKey}/${nextId++}`;
    codeIds.set(go, id);
  }
  return id;
}
