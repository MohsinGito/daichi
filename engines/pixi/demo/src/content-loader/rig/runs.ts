// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * A character's draw list as an engine draws it: runs of triangles with one blend and one colour,
 * masks already cut. How many there are and how long each is hardly changes while a move plays, so
 * the lists are used again.
 */
import { cut, parts } from "./cut";
import type { DrawCommand, DrawItem } from "./draw";
import type { Blend, Rgba } from "./model";

/** Triangles to draw at once: pixels of the art, y up, the feet at 0, 0. */
export interface Run {
  blend: Blend;
  /** What the picture is multiplied by: red, green, blue and alpha, from 0 to 1. */
  color: Rgba;
  /**
   * `x, y` of each point. The lists only get longer: what is too much draws nothing, its points
   * stand on the last one and its triangles have no size.
   */
  positions: Float32Array;
  /** `u, v` of each point: 0, 0 is the picture's top left corner, 1, 1 its bottom right one. */
  uvs: Float32Array;
  /** Three points for each triangle. */
  triangles: Uint32Array;
}

interface Group {
  blend: Blend;
  color: Rgba;
  items: DrawItem[];
}

const isSame = (a: Group, b: DrawItem) =>
  a.blend === b.blend && a.color.every((v, i) => Math.abs(v - (b.color[i] ?? 0)) < 0.001);

function groupsOf(list: readonly DrawCommand[]): Group[] {
  const groups: Group[] = [];
  let mask: number[][] | undefined;
  for (const command of list) {
    if (command.kind === "clip") mask = parts(command.polygon);
    if (command.kind === "unclip") mask = undefined;
    if (command.kind !== "draw") continue;
    const item = mask ? cut(command, mask) : command;
    const last = groups.at(-1);
    if (last && isSame(last, item)) last.items.push(item);
    else groups.push({ blend: item.blend, color: item.color, items: [item] });
  }
  return groups;
}

/** Room for `count` numbers: the same list for as long as it is long enough. */
function room<T extends Float32Array | Uint32Array>(
  list: T | undefined,
  count: number,
  make: new (length: number) => T,
): T {
  if (list && list.length >= count) return list;
  // Whole points and whole triangles.
  const more = 6 * Math.ceil(((list?.length ?? 0) * 1.5) / 6);
  return new make(Math.max(count, more));
}

/** The runs of one character. What it gives counts until it is asked again. */
export class Runs {
  private readonly all: Run[] = [];

  of(list: readonly DrawCommand[]): readonly Run[] {
    const groups = groupsOf(list);
    groups.forEach((group, i) => {
      this.all[i] = fill(this.all[i], group);
    });
    return this.all.slice(0, groups.length);
  }
}

function fill(run: Run | undefined, { blend, color, items }: Group): Run {
  let points = 0;
  let corners = 0;
  for (const item of items) {
    points += item.positions.length;
    corners += item.triangles.length;
  }
  const out: Run = {
    blend,
    color,
    positions: room(run?.positions, points, Float32Array),
    uvs: room(run?.uvs, points, Float32Array),
    triangles: room(run?.triangles, corners, Uint32Array),
  };
  let point = 0;
  let corner = 0;
  for (const item of items) {
    out.positions.set(item.positions, point);
    out.uvs.set(item.uvs, point);
    for (const index of item.triangles) out.triangles[corner++] = point / 2 + index;
    point += item.positions.length;
  }
  for (; point < out.positions.length; point++) {
    out.positions[point] = out.positions[point - 2] ?? 0;
    out.uvs[point] = out.uvs[point - 2] ?? 0;
  }
  out.triangles.fill(0, corner);
  return out;
}
