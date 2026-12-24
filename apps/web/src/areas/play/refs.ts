/** Content refs from the files the game reports (pure, so tests and comments can use them). */

/** Whether a content file name is one of the game's own (`/src/ui/shop.screen.json`). */
export function isOwnedFile(file: string): boolean {
  return file.startsWith("/");
}

/** The content ref for a node's file, for opening it in Scene view. */
export function refOfFile(file: string): string | undefined {
  if (isOwnedFile(file)) {
    const own = /([^/]+)\.(screen|actor|scene)\.json$/.exec(file);
    return own ? `${own[2] === "screen" ? "ui" : own[2]}:${own[1]}` : undefined;
  }
  const m = /^(scenes|actors|ui)\/(.+?)\.(scene|actor|layout)\.json$/.exec(file);
  if (!m) return undefined;
  return m[1] === "scenes" ? `scene:${m[2]}` : m[1] === "actors" ? `actor:${m[2]}` : `ui:${m[2]}`;
}

/**
 * The ref a node drags into Ask Daichi as: a whole scene, actor or screen file as that item
 * (`actor:hero`), else the node itself (`node:<file>#<pointer>`, or `node:<code line>` when code
 * made it), which Daichi describes to the agent by where it is set.
 */
export function refOfNode(source: { file: string; pointer: string } | { code: string }): string {
  if ("code" in source) return `node:${source.code.replace(/^(.*:\d+):\d+$/, "$1")}`;
  const whole = source.pointer === "" || source.pointer === "/";
  return (whole && refOfFile(source.file)) || `node:${source.file}#${source.pointer}`;
}

/** The files Scene view and the moment editor open, by the kind the index gives their items. */
const OWN_FILES = {
  ui: { folder: "ui", suffix: "screen" },
  scene: { folder: "scenes", suffix: "scene" },
  actor: { folder: "actors", suffix: "actor" },
  component: { folder: "actors", suffix: "actor" },
  moment: { folder: "feel", suffix: "feel" },
} as const;

export type FileKind = keyof typeof OWN_FILES;

/**
 * Where a new content file goes when the game has none of that id yet: beside the game's other
 * files of the kind, else in `src/<folder>/`. `paths` are the game's content files.
 */
export function newContentFile(kind: FileKind, id: string, paths: readonly string[]): string {
  const { folder, suffix } = OWN_FILES[kind];
  const sibling = paths.find((p) => p.endsWith(`.${suffix}.json`));
  const dir = sibling ? sibling.slice(0, sibling.lastIndexOf("/")) : `src/${folder}`;
  return `/${dir}/${id}.${suffix}.json`;
}
