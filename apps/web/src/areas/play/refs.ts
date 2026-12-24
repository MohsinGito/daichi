/** Content refs from the files the game reports (pure, so tests and comments can use them). */

/** A content file's name for edits and the live link, from its path in the project. */
export function nameOf(path: string): string {
  return `/${path}`;
}

/** A content file's path in the project, from its name. */
export function pathOf(name: string): string {
  return name.slice(1);
}

/** The content ref for a node's file, for opening it in Scene view. */
export function refOfFile(file: string): string | undefined {
  const m = /([^/]+)\.(screen|actor|scene)\.json$/.exec(file);
  return m ? `${m[2] === "screen" ? "ui" : m[2]}:${m[1]}` : undefined;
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
const FILES = {
  ui: { folder: "ui", suffix: "screen" },
  scene: { folder: "scenes", suffix: "scene" },
  actor: { folder: "actors", suffix: "actor" },
  moment: { folder: "feel", suffix: "feel" },
} as const;

export type FileKind = keyof typeof FILES;

/**
 * Where a new content file goes when the game has none of that id yet: beside the game's other
 * files of the kind, else in `src/<folder>/`. `paths` are the game's content files.
 */
export function newContentFile(kind: FileKind, id: string, paths: readonly string[]): string {
  const { folder, suffix } = FILES[kind];
  const sibling = paths.find((p) => p.endsWith(`.${suffix}.json`));
  const dir = sibling ? sibling.slice(0, sibling.lastIndexOf("/")) : `src/${folder}`;
  return nameOf(`${dir}/${id}.${suffix}.json`);
}
