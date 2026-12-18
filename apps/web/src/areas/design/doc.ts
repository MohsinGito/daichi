/** A doc file cut into its frontmatter (kept as written, with the blank lines after it) and the
 * markdown the page shows. `front + body` is the file again. */
export function splitDoc(text: string): { front: string; body: string } {
  const m = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)(?:[ \t]*\r?\n)*/.exec(text);
  return m ? { front: m[0], body: text.slice(m[0].length) } : { front: "", body: text };
}

/**
 * A picture or link a doc names, as a project path: relative to the doc's folder (`images/x.png`
 * in `docs/features/pets.md` is `docs/features/images/x.png`). `null` for web addresses.
 */
export function docRelative(docPath: string, src: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith("//")) return null;
  const clean = decodeURI(src.split(/[?#]/)[0] ?? "");
  const parts = clean.startsWith("/") ? [] : docPath.split("/").slice(0, -1);
  for (const seg of clean.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

/** The doc id (`features/pets`) a link points at, when it is another doc (`pets.md#rules`). */
export function linkedDoc(docPath: string, href: string): string | null {
  const path = docRelative(docPath, href);
  const id = path?.match(/^docs\/(.+)\.md$/)?.[1];
  return id ?? null;
}
