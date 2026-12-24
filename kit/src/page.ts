/**
 * What Daichi's link and stages know of a page, whatever its engine: the game's content files,
 * kept current in place, what the page was opened to show, and what Daichi can jump to and run in
 * it.
 */
import type { Content } from "@daichi/runtime/content/content";
import type { Json, JsonObject } from "@daichi/runtime/content/json";
import { obj } from "@daichi/runtime/content/json";
import { expandStates } from "@daichi/runtime/content/states";
import { ContentStore } from "@daichi/runtime/content/store";
import type { LinkMode } from "./messages";
import { readMode } from "./messages";
import { names } from "./names";
import { Probes } from "./probes";

export class DaichiPage extends ContentStore {
  readonly probes = new Probes();
  declare readonly mode: LinkMode;
  /**
   * Settles once `?scenario=` has run (at once without one), for the Scene view's `edit`: false
   * when it threw or the game never registered it.
   */
  readonly ready: Promise<boolean>;

  constructor(content: Content, mode: LinkMode = readMode(location.search)) {
    super(content, { dev: true, mode, tag: "daichi" });
    this.ready =
      mode.mode === "game" && mode.scenario
        ? jumpWhenRegistered(this.probes, mode.scenario, mode.inputs)
        : Promise.resolve(true);
    // Daichi's captures read the issues from the page.
    (globalThis as Record<string, unknown>).__daichiIssues = () => this.issues().map(names.issue);
    // A content file saved on disk (the link's Vite plugin sends it).
    if (typeof window === "undefined") return;
    window.addEventListener("daichi:reload", (e) => {
      const { files } = (e as CustomEvent<{ files: Record<string, Json | null> }>).detail;
      this.resetIssues();
      this.reload(files);
    });
  }

  /** A screen's sample states with `@repeat` expanded, keyed by state name. */
  states(id: string): JsonObject {
    return expandStates(obj(this.content.layouts[id]?.states));
  }
}

/** Longest a page opened on a Scenario waits for the game to register it. */
const OPEN_MS = 15000;

/**
 * `?daichi=game&scenario=<id>` (a Before shot, doc 28): jumps to the Scenario as soon as the game
 * registers it, after the frame that registered it. Settles once the Scenario's run has: false
 * when it threw, or when the game didn't register it in time.
 */
function jumpWhenRegistered(
  probes: Probes,
  id: string,
  inputs: Record<string, unknown> | undefined,
): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false;
    const late = setTimeout(() => {
      if (done) return;
      done = true;
      off();
      console.warn(`[daichi] no scenario "${id}"`);
      resolve(false);
    }, OPEN_MS);
    const off = probes.onScenarios((list) => {
      if (done || !list.some((s) => s.id === id)) return;
      done = true;
      clearTimeout(late);
      setTimeout(() => {
        off();
        void probes.run(id, inputs).then(resolve);
      }, 0);
    });
  });
}
