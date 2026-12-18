import { describe, expect, it } from "vitest";
import { merge3, same } from "./merge";

const piece = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  x: 0,
  y: 0,
  ...extra,
});
const names = (scene: { pieces: { name: string }[] }) => scene.pieces.map((p) => p.name);

describe("merge3", () => {
  const base = { pieces: [piece("body"), piece("head"), piece("arm")], comments: [] };

  it("keeps what each side changed", () => {
    const mine = {
      ...base,
      pieces: [piece("body"), piece("head"), piece("arm", { x: -18, y: 9 })],
    };
    const theirs = {
      ...base,
      pieces: [piece("body"), piece("head", { image: "scene/pieces/head-2.png" }), piece("arm")],
      comments: [{ id: "c1", text: "redrawn" }],
    };
    expect(merge3(base, mine, theirs)).toEqual({
      pieces: [
        piece("body"),
        piece("head", { image: "scene/pieces/head-2.png" }),
        piece("arm", { x: -18, y: 9 }),
      ],
      comments: [{ id: "c1", text: "redrawn" }],
    });
  });

  it("merges one item's fields, and mine wins where both changed the same one", () => {
    const mine = { ...base, pieces: [piece("body", { x: 5 }), piece("head"), piece("arm")] };
    const theirs = {
      ...base,
      pieces: [
        piece("body", { x: 9, image: "scene/pieces/body.png" }),
        piece("head"),
        piece("arm"),
      ],
    };
    expect(merge3(base, mine, theirs).pieces[0]).toEqual(
      piece("body", { x: 5, image: "scene/pieces/body.png" }),
    );
  });

  it("keeps items the other side added, where they sat, and drops the ones it removed", () => {
    const mine = { ...base, pieces: [piece("body", { x: 3 }), piece("head"), piece("arm")] };
    const theirs = { ...base, pieces: [piece("body"), piece("hat"), piece("head")] };
    const out = merge3(base, mine, theirs);
    expect(names(out)).toEqual(["body", "hat", "head"]);
    expect(out.pieces[0]).toEqual(piece("body", { x: 3 }));
  });

  it("keeps my order and my removals, with their new items after the same neighbour", () => {
    const mine = { ...base, pieces: [piece("arm"), piece("body")] };
    const theirs = {
      ...base,
      pieces: [piece("body"), piece("tail"), piece("head", { x: 4 }), piece("arm")],
    };
    expect(names(merge3(base, mine, theirs))).toEqual(["arm", "body", "tail"]);
  });

  it("takes a list without names, or a plain value, whole", () => {
    const at = {
      outline: [
        [0, 0],
        [4, 0],
        [4, 4],
      ],
      scale: 1,
    };
    const mine = { ...at, scale: 2 };
    const theirs = {
      ...at,
      outline: [
        [0, 0],
        [8, 0],
        [8, 8],
      ],
    };
    expect(merge3(at, mine, theirs)).toEqual({ outline: theirs.outline, scale: 2 });
    expect(merge3(at, { ...at, outline: [[1, 1]] }, theirs).outline).toEqual([[1, 1]]);
  });

  it("is theirs itself when nothing of mine differs", () => {
    const theirs = { ...base, comments: [{ id: "c1", text: "hi" }] };
    expect(merge3(base, { ...base }, theirs)).toBe(theirs);
    expect(merge3(base, theirs, { ...theirs })).not.toBe(base);
  });

  it("reads a key set to undefined as a missing key", () => {
    expect(same({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(same({ a: [1, 2] }, { a: [1, 3] })).toBe(false);
  });
});
