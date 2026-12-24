// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * A game's rigged characters as its own files: each `<id>.rig.json` Daichi made from the
 * character's sources, wherever the game keeps it. The file name is the id. Files load the first
 * time they're asked for, so a game with many characters only downloads the ones a scene uses.
 */
import { asShippedRig } from "./live";
import type { ShippedRig } from "./shipped";

const pictures = new WeakMap<ShippedRig, HTMLImageElement>();

/** The picture a loaded character is cut from, ready to draw. */
export function pictureOf(file: ShippedRig): HTMLImageElement {
  const picture = pictures.get(file);
  if (picture) return picture;
  throw new Error("this character's picture isn't loaded: it comes with `characters.load`");
}

async function loadPicture(file: ShippedRig): Promise<void> {
  if (pictures.has(file)) return;
  const picture = new Image();
  picture.src = file.atlas.image;
  await picture.decode();
  pictures.set(file, picture);
}

/** The character id a rig file's path names (`/src/characters/wren.rig.json` → `wren`). */
export function rigFileId(path: string): string | undefined {
  return /([^/]+)\.rig\.json$/.exec(path)?.[1];
}

export class RigFiles {
  private readonly files = new Map<string, () => Promise<unknown>>();
  private readonly loaded = new Map<string, ShippedRig>();
  private readonly loading = new Map<string, Promise<void>>();

  /** `files`: how each rig file loads, by its path (a lazy `import.meta.glob`). */
  constructor(files: Record<string, () => Promise<unknown>>) {
    for (const [path, load] of Object.entries(files)) {
      const id = rigFileId(path);
      if (!id) continue;
      if (this.files.has(id))
        console.warn(`[characters] two files are named ${id}.rig.json; using ${path}`);
      this.files.set(id, load);
    }
  }

  /** Every character the game has a file for. */
  ids(): string[] {
    return [...this.files.keys()].sort();
  }

  /** Whether a character is loaded and ready for `add`. */
  ready(id: string): boolean {
    return this.loaded.has(id);
  }

  /** Loads these characters' files (the ones already loaded, or loading, aren't fetched again). */
  async load(ids: readonly string[]): Promise<void> {
    await Promise.all(ids.map((id) => this.loadOne(id)));
  }

  private loadOne(id: string): Promise<void> {
    if (this.loaded.has(id)) return Promise.resolve();
    const pending = this.loading.get(id);
    if (pending) return pending;
    const load = this.files.get(id);
    if (!load)
      return Promise.reject(new Error(`no character "${id}" (no ${id}.rig.json in the game)`));
    const done = load()
      .then(async (raw) => {
        const file = asShippedRig(raw);
        if (!file)
          throw new Error(`${id}.rig.json isn't a rig Daichi made (bake it again in Daichi)`);
        await loadPicture(file);
        this.loaded.set(id, file);
      })
      .finally(() => this.loading.delete(id));
    this.loading.set(id, done);
    return done;
  }

  /** Lets go of characters no scene shows any more. */
  unload(ids: readonly string[]): void {
    for (const id of ids) this.loaded.delete(id);
  }

  /** A loaded character's rig. */
  protected rig(id: string): ShippedRig {
    const file = this.loaded.get(id);
    if (file) return file;
    throw new Error(`character "${id}" isn't loaded yet (await characters.load(["${id}"]) first)`);
  }

  /** The rig a content file names, or nothing yet: `then` runs once it has loaded. */
  protected rigSoon(id: string, then: () => void): ShippedRig | undefined {
    const file = this.loaded.get(id);
    if (!file)
      this.loadOne(id).then(then, (err: Error) => console.warn(`[characters] ${err.message}`));
    return file;
  }
}
