import type { Asset } from "@/generated/Asset";
import type { Usage } from "@/generated/Usage";
import { fileName } from "@/lib/utils";

const clean = (p: string) => p.replace(/^\.?\/+/, "");

/**
 * What uses each file, by its path. A content file names a picture as the game loads it: the
 * first file whose path ends with it. Looked up by file name, as a big game has thousands of both.
 */
export function usesByFile(files: Asset[], refs: Usage[]): Map<string, Usage[]> {
  const byName = new Map<string, Asset[]>();
  for (const a of files) push(byName, fileName(a.path), a);
  const out = new Map<string, Usage[]>();
  for (const u of refs) {
    const id = clean(u.toRef.slice("asset:".length));
    const file = byName.get(fileName(id))?.find((a) => a.path === id || a.path.endsWith(`/${id}`));
    if (file) push(out, file.path, u);
  }
  return out;
}

function push<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
