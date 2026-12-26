import {
  type Bitmap,
  type BodyFile,
  type BuiltBody,
  bodyImages,
  buildBody,
  type Region,
  type ResolveRegion,
  type Template,
} from "@daichi/runtime/rig";
import { Poser } from "@daichi/runtime/tools/anim";
import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import { rpc } from "@/data/core";
import { useAnim, useProjectId } from "@/data/project";
import type { AnimState } from "@/generated/AnimState";
import { type DraftKit, draftNow, useDraft } from "../drafts";
import {
  characterPath,
  croppedRegion,
  type LoadedImage,
  useCharacterImages,
  useLibrary,
} from "./assets";

export interface BodyKit {
  /** The character id. */
  id: string;
  anim: AnimState | undefined;
  template: Template | undefined;
  /** The body as edited (written on Save). */
  body: BodyFile | null;
  /** Rig built from the body (stance as setup). */
  built: BuiltBody | null;
  poser: Poser | null;
  /** Images by body-relative path, with pixels. */
  bitmaps: Map<string, Bitmap>;
  /** The loaded images by body-relative path (URL, cropped picture, box). */
  images: Map<string, LoadedImage>;
  imagesReady: boolean;
  version: number;
  resolve: ResolveRegion;
  pageSource: (page: string) => TexImageSource | null;
  /** Replace the body (one undo step); `local` is a drag in progress. */
  commit: (next: BodyFile, options?: { local?: boolean }) => void;
  /**
   * Like `commit`, after the core gives bendy pieces fresh meshes (joints, pieces or dangles
   * changed). Shown at once; a later change wins over a slow answer.
   */
  commitRemeshed: (next: BodyFile) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Body-relative paths of the base part files (`parts/*.png`). */
  partPaths: string[];
  /** Outfit folder → body-relative paths of its part files (`parts/knight/*.png`). */
  outfitParts: Map<string, string[]>;
}

/** The body's unsaved draft, with undo (written on Save), and the ways to change it. */
export interface BodyEdits extends DraftKit<BodyFile | null> {
  /** Replace the body (one undo step); `local` is a drag in progress. */
  commit: (next: BodyFile, options?: { local?: boolean }) => void;
  /**
   * Like `commit`, after the core gives bendy pieces fresh meshes (joints, pieces or dangles
   * changed). Shown at once; the answer is dropped when the body changed meanwhile.
   */
  commitRemeshed: (next: BodyFile) => void;
}

/** The body's draft and its edits, without its pictures (the Pose tab's drawing needs only these). */
export function useBodyEdits(id: string): BodyEdits {
  const project = useProjectId();
  const anim = useAnim(id);
  const saved = (anim?.body ?? null) as BodyFile | null;
  const key = `${project}/${id}/body`;
  const write = useCallback(
    async (body: BodyFile | null) => {
      if (project && body) await rpc("anim.body.save", { project, id, body: body as never });
    },
    [project, id],
  );
  const h = useDraft(key, saved, write);
  const { preview, record } = h;
  const commit = useCallback(
    (next: BodyFile, options?: { local?: boolean }) =>
      options?.local ? preview(next) : record(next),
    [preview, record],
  );
  const commitRemeshed = useCallback(
    (next: BodyFile) => {
      preview(next);
      if (!project) return;
      // Any edit since (here, or on the other tab) wins over a slow answer.
      const still = () => draftNow(key) === next;
      rpc("anim.body.remesh", { project, id, body: next as never })
        .then((meshed) => {
          if (still()) record(meshed as unknown as BodyFile);
        })
        .catch((e: Error) => {
          toast.error(e.message);
          if (still()) record(next);
        });
    },
    [preview, record, project, id, key],
  );
  return { ...h, commit, commitRemeshed };
}

/** A rigged character's body, its built rig and images, with undo (one step per change). */
export function useBody(id: string): BodyKit {
  const project = useProjectId();
  const anim = useAnim(id);
  const library = useLibrary();
  const edits = useBodyEdits(id);
  const body = edits.present;
  const template = useMemo(
    () => library?.templates.find((t) => t.id === (body?.template ?? "humanoid")),
    [library, body?.template],
  );
  const prefix = `.daichi/characters/${id}/`;
  const { partPaths, outfitParts, allParts } = useMemo(() => {
    const rel = (p: string) => (p.startsWith(prefix) ? p.slice(prefix.length) : p);
    const base: string[] = [];
    const byOutfit = new Map<string, string[]>();
    for (const p of anim?.parts ?? []) {
      if (p.outfit) byOutfit.set(p.outfit, [...(byOutfit.get(p.outfit) ?? []), rel(p.path)]);
      else base.push(rel(p.path));
    }
    return {
      partPaths: base,
      outfitParts: byOutfit,
      allParts: (anim?.parts ?? []).map((p) => rel(p.path)),
    };
  }, [anim?.parts, prefix]);
  const paths = useMemo(
    () => [...new Set([...bodyImages(body), ...allParts])].sort(),
    [body, allParts],
  );
  const images = useCharacterImages(project, id, paths);
  const bitmaps = useMemo(() => {
    const m = new Map<string, Bitmap>();
    for (const [k, v] of images.loaded) m.set(k, v.bitmap);
    return m;
  }, [images.loaded]);
  const built = useMemo(() => {
    if (!body || body.joints.length === 0) return null;
    try {
      return buildBody(body);
    } catch {
      return null;
    }
  }, [body]);
  const poser = useMemo(
    () => (built && template ? new Poser(built, template) : null),
    [built, template],
  );

  // Worked out once per image (the stage asks for every piece, every frame).
  const regions = useMemo(() => {
    const m = new Map<string, Region>();
    for (const [k, l] of images.loaded)
      m.set(k, croppedRegion(k, l.bitmap.width, l.bitmap.height, l.box));
    return m;
  }, [images.loaded]);
  const resolve: ResolveRegion = useCallback((img) => regions.get(img), [regions]);
  const pageSource = useCallback(
    (page: string) => images.loaded.get(page)?.page ?? null,
    [images.loaded],
  );

  return {
    id,
    anim,
    template,
    body,
    built,
    poser,
    bitmaps,
    images: images.loaded,
    imagesReady: images.ready,
    version: images.version,
    resolve,
    pageSource,
    commit: edits.commit,
    commitRemeshed: edits.commitRemeshed,
    undo: edits.undo,
    redo: edits.redo,
    canUndo: edits.canUndo,
    canRedo: edits.canRedo,
    partPaths,
    outfitParts,
  };
}

/** Reads dropped files as base64 for `anim.parts.add`. */
export async function readParts(files: File[]): Promise<{ name: string; data: string }[]> {
  const out: { name: string; data: string }[] = [];
  for (const f of files) {
    const buf = new Uint8Array(await f.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) {
      bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    }
    out.push({ name: f.name, data: btoa(bin) });
  }
  return out;
}

export { characterPath };
