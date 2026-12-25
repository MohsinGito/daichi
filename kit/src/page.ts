/**
 * What Daichi knows of a page, whatever its engine: what it was opened to show, and the game's
 * content files, kept current in place.
 */
import { applyFile, type Content } from "@daichi/runtime/content/content";
import { type JsonObject, obj } from "@daichi/runtime/content/json";
import { applyPatch, type PatchOp } from "@daichi/runtime/content/patch";
import { expandStates } from "@daichi/runtime/content/states";
import { ContentStore } from "@daichi/runtime/content/store";
import { type LinkMode, readMode } from "./messages";
import { names } from "./names";

export class DaichiPage extends ContentStore {
  declare readonly mode: LinkMode;

  constructor(content: Content, mode: LinkMode = readMode(location.search)) {
    super(content, { dev: true, mode, tag: "daichi" });
    // Daichi's captures read the issues from the page.
    (globalThis as Record<string, unknown>).__daichiIssues = () => this.issues().map(names.issue);
  }

  /**
   * The page shows one scene, actor or screen of the game by itself, on Daichi's own stage. The
   * game isn't drawn, and needn't start.
   */
  get alone(): boolean {
    return this.mode.mode !== "game";
  }

  /** A screen's sample states with `@repeat` expanded, keyed by state name. */
  states(id: string): JsonObject {
    return expandStates(obj(this.content.layouts[id]?.states));
  }

  /** Changes a file that the picture shows already: nothing is built again. */
  note(file: string, ops: PatchOp[]): void {
    const json = this.fileJson(file);
    if (json !== undefined) applyFile(this.content, file, applyPatch(json, ops));
  }
}
