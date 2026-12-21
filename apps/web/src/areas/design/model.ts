import type { DocEntry } from "@/generated/DocEntry";
import type { Release } from "@/generated/Release";

/** The main design: the one page the others hang from (`docs/brief.md`). */
export const MAIN = "brief";

/** Where Design is, from its route path. */
export type DesignRoute =
  /** `#/design`: every doc as a card; `#/design/docs/<folder>` shows one folder. */
  | { page: "home"; folder?: string }
  /** `#/design/rules`. */
  | { page: "rules" }
  /** `#/design/doc/<doc id>` (its page) or `#/design/board/<doc id>` (its part of the board;
   * `#/design/board` alone is the main design's: the whole board). */
  | { page: "doc"; id: string; view: "page" | "board" };

export function parseRoute(path: readonly string[]): DesignRoute {
  const [first, second] = path;
  const id = path.slice(1).join("/");
  if (first === "doc" && second) return { page: "doc", id, view: "page" };
  if (first === "board") return { page: "doc", id: id || MAIN, view: "board" };
  if (first === "rules") return { page: "rules" };
  if (first === "docs" && second) return { page: "home", folder: second };
  return { page: "home" };
}

/** The route path of a doc's page or its part of the board. */
export const docPath = (id: string, view: "page" | "board" = "page"): string[] =>
  view === "board" && id === MAIN
    ? ["board"]
    : [view === "board" ? "board" : "doc", ...id.split("/")];

/** Where a doc stands: written, agreed by the user, or built by a release. */
export type DocState =
  | { word: "Draft" }
  | { word: "Decided" }
  | { word: "In the game"; release: string };

/**
 * A doc is in the game once a feature that names it (`docs:` in a release) is done; else it is
 * what its `status` says.
 */
export function docState(doc: DocEntry, releases: readonly Release[] | undefined): DocState {
  const built = releases?.find((r) =>
    r.features.some((f) => f.status === "done" && f.docs.includes(doc.id)),
  );
  if (built) return { word: "In the game", release: built.version };
  return { word: doc.status === "decided" ? "Decided" : "Draft" };
}

/** A doc file with its `status` set (frontmatter added when it has none). */
export function withStatus(text: string, status: "draft" | "decided"): string {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return `---\nstatus: ${status}\n---\n${text}`;
  const front = m[1] ?? "";
  const next = /^status:.*$/m.test(front)
    ? front.replace(/^status:.*$/m, `status: ${status}`)
    : `${front}\nstatus: ${status}`;
  return `---\n${next}\n---${text.slice(m[0].length)}`;
}

/** A new doc's id from its name (`Daily reward` → `daily-reward`). */
export const docId = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
