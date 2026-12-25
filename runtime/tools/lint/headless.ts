/**
 * Layout lint with no engine and no DOM (doc 04): every layout × state × device through the same
 * `computeLayout` + `lintLayout` the game and the editor run, so Daichi's lint agrees with them.
 * Text is measured with the glyph estimate. Daichi's core runs this bundled (`main.ts`, built by
 * `npm run gen:bundles`) under node and merges the issues into its own lint.
 */
import type { Design } from "../../src/content/content";
import type { JsonObject } from "../../src/content/json";
import { obj, quad } from "../../src/content/json";
import { computeLayout, uiScale } from "../../src/content/layout";
import { lintLayout } from "../../src/content/lint";
import { expandStates } from "../../src/content/states";

export interface HeadlessDevice {
  id: string;
  /** CSS pixels. */
  width: number;
  height: number;
  dpr: number;
  /** Safe-area insets in CSS pixels: top, right, bottom, left. */
  safe?: [number, number, number, number];
}

export interface HeadlessInput {
  design: Design;
  tokens: JsonObject;
  /** Actor files by id. */
  actors: Record<string, JsonObject>;
  /** Screen files by id, without their states. */
  layouts: Record<string, JsonObject>;
  /** Each screen's sample states (`@repeat` not yet expanded). */
  states: Record<string, JsonObject>;
  devices: HeadlessDevice[];
}

export interface HeadlessIssue {
  layout: string;
  state: string;
  device: string;
  code: string;
  node: string;
  severity: "error" | "warning";
  message: string;
}

/** Lints every layout in every state on every device. */
export function lintHeadless(input: HeadlessInput): HeadlessIssue[] {
  const out: HeadlessIssue[] = [];
  for (const [layout, file] of Object.entries(input.layouts)) {
    const root = obj(file?.root);
    if (!root) continue;
    const expanded = expandStates(input.states[layout]);
    const states = Object.keys(expanded).length > 0 ? expanded : { default: {} };
    for (const [state, data] of Object.entries(states)) {
      for (const device of input.devices) {
        const scale = uiScale(input.design, device.width, device.height);
        const screen = { w: device.width / scale, h: device.height / scale };
        const safe = (quad(device.safe) ?? [0, 0, 0, 0]).map((v) => v / scale) as [
          number,
          number,
          number,
          number,
        ];
        const nodes = computeLayout({
          root,
          state: obj(data) ?? {},
          tokens: input.tokens,
          actors: input.actors,
          screen,
          safe,
          scale,
        });
        for (const issue of lintLayout(nodes, screen)) {
          out.push({ layout, state, device: device.id, ...issue });
        }
      }
    }
  }
  return out;
}
