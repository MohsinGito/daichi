import { describe, expect, it } from "vitest";
import * as H from "@/lib/history";
import {
  type Draft,
  draftNow,
  fileChanged,
  recordTogether,
  redoDrafts,
  undoDrafts,
} from "./drafts";

type Doc = { pieces: { name: string; x: number }[] };
const doc = (...pieces: [string, number][]): Doc => ({
  pieces: pieces.map(([name, x]) => ({ name, x })),
});
const draft = (file: Doc, ...edits: Doc[]): Draft => ({
  h: edits.reduce((h, next) => H.record(h, next), H.initial<unknown>(file)),
  synced: file,
  write: async () => undefined,
});

describe("fileChanged", () => {
  it("puts an agent's changes under unsaved edits, in every undo step", () => {
    const file = doc(["body", 0], ["arm", 0]);
    const d = draft(file, doc(["body", 0], ["arm", -18]));
    const agent = doc(["body", 0], ["arm", 0], ["hat", 7]);
    const next = fileChanged(d, agent);
    expect(next.h.present).toEqual(doc(["body", 0], ["arm", -18], ["hat", 7]));
    expect(next.h.present).not.toBe(next.synced);
    // Undo takes back the user's move, not the agent's hat.
    expect(H.undo(next.h).present).toBe(agent);
  });

  it("takes the file as it is when nothing is unsaved", () => {
    const file = doc(["body", 0]);
    const agent = doc(["body", 4]);
    const next = fileChanged(draft(file), agent);
    expect(next.h.present).toBe(agent);
    expect(next.synced).toBe(agent);
  });

  it("leaves the draft alone when the file comes back the same", () => {
    const file = doc(["body", 0]);
    const d = draft(file, doc(["body", 2]));
    expect(fileChanged(d, doc(["body", 0]))).toBe(d);
  });
});

describe("undo across files", () => {
  const read = (k: string) => draftNow(k);
  it("takes back an edit made in several files as one step", () => {
    const w = async () => undefined;
    const edit = (key: string, v: number) => ({ key, saved: 0, write: w, next: () => v });
    recordTogether([edit("t/a/body", 1)]);
    recordTogether([edit("t/a/body", 2), edit("t/a/move/x", 2)]);
    recordTogether([edit("t/a/move/x", 3)]);
    // From the body: the shared step goes back in both, and the move's later step with it.
    undoDrafts(["t/a/body"]);
    expect(read("t/a/body")).toBe(1);
    expect(read("t/a/move/x")).toBe(0);
    redoDrafts(["t/a/body"]);
    expect(read("t/a/body")).toBe(2);
    expect(read("t/a/move/x")).toBe(2);
    // The latest step among several files goes first.
    redoDrafts(["t/a/move/x"]);
    expect(read("t/a/move/x")).toBe(3);
    undoDrafts(["t/a/body", "t/a/move/x"]);
    expect(read("t/a/move/x")).toBe(2);
    expect(read("t/a/body")).toBe(2);
  });
});
