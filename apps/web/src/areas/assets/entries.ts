import { useMemo } from "react";
import { spotRef } from "@/data/attach";
import { useContent, useProjectId } from "@/data/project";
import { useRpc } from "@/data/queries";
import type { Asset } from "@/generated/Asset";
import type { Usage } from "@/generated/Usage";
import { fileName } from "@/lib/utils";

/*
 * What the Assets tab lists: every file the game shows or plays (the index's asset list, outside
 * Daichi's own folder), each with its folder and what uses it. Effects aren't here: each plays on
 * its own in Play › Scenarios (VFX).
 */

export type Kind = "image" | "video" | "model" | "audio" | "font";

/** What a content kind is called as a "Used by" group. */
export const USED_BY: Record<string, string> = {
  ui: "Screens",
  actor: "Actors",
  scene: "Scenes",
  component: "Kit",
  moment: "Effects",
  character: "Characters",
};

/** One place that uses an asset: the content item, or the file for code. */
export interface Use {
  ref: string | null;
  label: string;
  group: string;
  /** What it drags into the chat as: the content item, else the file and line. */
  drag: string;
}

export interface Entry {
  key: string;
  kind: Kind;
  name: string;
  /** The project-relative file. */
  path: string;
  folder: string;
  uses: Use[];
  asset?: Asset;
}

/** The folder a file sits in, by its own name (`public/assets/ui/gem.png` → `ui`). */
function folderOf(path: string): string {
  const parts = path.split("/");
  return parts.length > 1 ? (parts[parts.length - 2] ?? "") : "Top folder";
}

const clean = (p: string) => p.replace(/^\.?\/+/, "");

function usesOf(list: Usage[], labels: Map<string, string>): Use[] {
  const seen = new Set<string>();
  const out: Use[] = [];
  for (const u of list) {
    const key = u.fromRef ?? u.path;
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = u.fromRef?.split(":")[0] ?? "";
    out.push({
      ref: u.fromRef,
      drag: u.fromRef ?? (u.line ? spotRef(u.path, u.line) : `file:${u.path}`),
      label: (u.fromRef && labels.get(u.fromRef)) ?? u.fromRef?.split(":")[1] ?? fileName(u.path),
      group: USED_BY[kind] ?? (u.source === "code" ? "Code" : kind || "Other"),
    });
  }
  return out;
}

export function useEntries(): Entry[] | undefined {
  const project = useProjectId();
  const content = useContent();
  const assets = useRpc("index.assets", project ? { project } : null);
  const assetRefs = useRpc("index.refs", project ? { project, kind: "asset" } : null);
  return useMemo(() => {
    if (!assets.data) return undefined;
    const labels = new Map((content ?? []).map((i) => [i.ref, i.title ?? i.id]));
    // A content file names a picture as the game loads it: the file whose path ends with it.
    const files = assets.data.filter(
      (a) => !a.path.startsWith(".daichi/") || a.path.startsWith(".daichi/content/"),
    );
    const byFile = new Map<string, Usage[]>();
    for (const u of assetRefs.data ?? []) {
      const id = clean(u.toRef.slice("asset:".length));
      const file = files.find((a) => a.path === id || a.path.endsWith(`/${id}`));
      if (file) byFile.set(file.path, [...(byFile.get(file.path) ?? []), u]);
    }
    const entries: Entry[] = files.map((a) => ({
      key: a.path,
      kind: a.kind,
      name: fileName(a.path),
      path: a.path,
      folder: folderOf(a.path),
      uses: usesOf(byFile.get(a.path) ?? [], labels),
      asset: a,
    }));
    return entries.sort((a, b) => a.name.localeCompare(b.name));
  }, [assets.data, assetRefs.data, content]);
}
