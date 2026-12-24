/**
 * Which line of the game's code made a thing (`src/scenes/Level.ts:2:14`), so Daichi can say it, and
 * change what is written there. Read from the stack while the thing is made, and mapped through the
 * dev server's source map once for each line. For every JavaScript engine: its link calls `madeHere`.
 */
import { loaderFolders } from "./files";
import { names } from "./names";

/** One line of the game's code that makes objects. */
interface Site {
  /**
   * `src/scenes/Level.ts:2:14` once the source map is read; until then the served position. None
   * when it turns out to be a library's, in a file that has the whole game in it.
   */
  at: string | undefined;
}

const sites = new Map<string, Site>();
const things = new WeakMap<object, Site>();

interface Frame {
  /** The served URL without its query (`http://localhost:5173/src/scenes/Level.ts`). */
  url: string;
  line: number;
  col: number;
}

/** A library's code, the server's, or Daichi's own. */
const NOT_THE_GAMES =
  /node_modules|\/\.vite\/|\/@vite\/|\/@id\/|\/\.daichi\/(?:local|engine|game)\//;

/** Served by the game's own server, not by a library's. */
const isHere = (url: string) => !/^https?:/.test(url) || url.startsWith(`${location.origin}/`);

/** Nobody writes a line this long: a library made small, that lies in the game's own folder. */
const LONG_LINE = 500;

/** In the game's copy of Daichi's loader: the line that called it is the one that counts. */
const inLoader = (url: string) => {
  const path = decodeURI(url.replace(/^https?:\/\/[^/]+/, ""));
  return loaderFolders.some((folder) => path.startsWith(folder));
};

/** The first stack frame in the game's own source; with `direct`, only when no other code is before it. */
export function gameFrame(stack: string, direct = false): Frame | undefined {
  for (const line of stack.split("\n")) {
    const m = /((?:https?:\/\/[^/\s]+)?\/[^\s?)]*?)(?:\?[^:\s)]*)?:(\d+):(\d+)\)?\s*$/.exec(line);
    if (!m) continue;
    const url = m[1] ?? "";
    if (inLoader(url)) continue;
    const col = Number(m[3]);
    if (isHere(url) && !NOT_THE_GAMES.test(url) && names.served(url) && col < LONG_LINE)
      return { url, line: Number(m[2]), col };
    if (direct) return undefined;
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

/** The original `[file, line, col]`, counted from 1, for a generated position, if mapped. */
function mapPosition(
  { lines, sources }: SourceMap,
  line: number,
  col: number,
): [string, number, number] | undefined {
  const segs = lines[line - 1];
  if (!segs || segs.length === 0) return undefined;
  let best: number[] | undefined;
  for (const s of segs) {
    if ((s[0] ?? 0) <= col - 1) best = s;
    else break;
  }
  best ??= segs[0];
  return best && [sources[best[1] ?? 0] ?? "", (best[2] ?? 0) + 1, (best[3] ?? 0) + 1];
}

/** What a served file was made of, and which place of it each line is. */
interface SourceMap {
  sources: string[];
  lines: number[][][];
}

/** The inline source map Vite appends to a served module, and other bundlers when asked to. */
function inlineMap(code: string): SourceMap | undefined {
  const m =
    /\/\/[#@] sourceMappingURL=data:application\/json;(?:charset=[^;,]+;)?base64,([A-Za-z0-9+/=]+)\s*$/.exec(
      code,
    );
  if (!m?.[1]) return undefined;
  try {
    const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
    const { mappings, sources } = JSON.parse(new TextDecoder().decode(bytes));
    return { sources, lines: decodeMappings(mappings) };
  } catch {
    return undefined;
  }
}

const maps = new Map<string, Promise<SourceMap | undefined>>();

function mapFor(url: string): Promise<SourceMap | undefined> {
  let p = maps.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.text() : ""))
      .then(inlineMap)
      .catch(() => undefined);
    maps.set(url, p);
  }
  return p;
}

function resolve(site: Site, f: Frame): void {
  void mapFor(f.url).then((map) => {
    // Without a map (plain JS served as is) the served position is the source position.
    const pos = map && mapPosition(map, f.line, f.col);
    if (!pos) return;
    const [source, line, col] = pos;
    // Webpack names its files `webpack://<package>/./src/main.ts`.
    const path = source.replace(/^webpack:\/\/[^/]*/, "");
    const { href } = new URL(path, new URL(f.url, location.href));
    site.at = NOT_THE_GAMES.test(href) ? undefined : `${names.served(href)}:${line}:${col}`;
  });
}

// --- recording ---------------------------------------------------------------------------------

/** What V8 (Chrome, Electron) adds to `Error`. */
const v8 = Error as unknown as {
  stackTraceLimit: number;
  /** `at.stack`: the calls that led to the newest call of `below`; none when it isn't running. */
  captureStackTrace(at: object, below?: object): void;
};

/** The calls that led here, `depth` of them. */
function stackHere(depth: number, below?: object): string {
  const at = { stack: "" };
  const limit = v8.stackTraceLimit;
  v8.stackTraceLimit = depth;
  v8.captureStackTrace(at, below);
  v8.stackTraceLimit = limit;
  return at.stack;
}

/** The line that is making an object now. */
function lineNow(makers: Iterable<object> | undefined): Frame | undefined {
  // Deep enough to get past the engine's own calls.
  if (!makers) return gameFrame(stackHere(40));
  for (const maker of makers) {
    const stack = stackHere(8, maker);
    if (/\n\s+at /.test(stack)) return gameFrame(stack, true);
  }
  return undefined;
}

function siteNow(makers: Iterable<object> | undefined): Site | undefined {
  const f = lineNow(makers);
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

/**
 * Notes which line of the game's code is making `thing` now. Call it while that line still runs: from
 * the engine's own "added" event, or a function of it that you wrapped.
 *
 * From inside the thing's constructor, say what makes such a thing: `makers` are the functions of the
 * engine that do, its class first and then the ones above it. The line is the one that called them,
 * also when the game's own class is one of them; and what a library makes for itself has none.
 */
export function madeHere(thing: object, makers?: Iterable<object>): void {
  if (things.has(thing)) return;
  const site = siteNow(makers);
  if (site) things.set(thing, site);
}

/** The line that made a thing (`src/scenes/Level.ts:2:14`), if the game's code did: its `source.code`. */
export function madeBy(thing: object): string | undefined {
  return things.get(thing)?.at;
}
