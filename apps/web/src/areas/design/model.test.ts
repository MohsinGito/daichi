import { describe, expect, it } from "vitest";
import type { DocEntry } from "@/generated/DocEntry";
import type { Feature } from "@/generated/Feature";
import type { Release } from "@/generated/Release";
import { docId, docPath, docState, MAIN, parseRoute, withStatus } from "./model";

const doc = (id: string, status = "draft"): DocEntry => ({
  path: `docs/${id}.md`,
  id,
  title: id,
  status,
  words: 10,
  cover: null,
  intro: "",
  board: [],
});

const feature = (docs: string[], status: Feature["status"]): Feature => ({
  id: "f",
  title: "F",
  why: "",
  docs,
  board: [],
  status,
  tasks: 1,
  done: status === "done" ? 1 : 0,
  comments: [],
});

const release = (version: string, features: Feature[]) =>
  ({ id: `v${version}`, version, features }) as unknown as Release;

describe("Design", () => {
  it("finds where Design is from the route", () => {
    expect(parseRoute([])).toEqual({ page: "home" });
    expect(parseRoute(["docs"])).toEqual({ page: "home" });
    expect(parseRoute(["docs", "gdd"])).toEqual({ page: "home", folder: "gdd" });
    expect(parseRoute(["rules"])).toEqual({ page: "rules" });
    expect(parseRoute(["doc", "features", "pets"])).toEqual({
      page: "doc",
      id: "features/pets",
      view: "page",
    });
    expect(parseRoute(["board", "features", "pets"])).toEqual({
      page: "doc",
      id: "features/pets",
      view: "board",
    });
    // The main design's board is the whole board.
    expect(parseRoute(["board"])).toEqual({ page: "doc", id: MAIN, view: "board" });
    // An old link to a stop of the game's page lands on Home.
    expect(parseRoute(["first-session"])).toEqual({ page: "home" });
  });

  it("goes to a doc's page or its board", () => {
    expect(docPath("features/pets")).toEqual(["doc", "features", "pets"]);
    expect(docPath("features/pets", "board")).toEqual(["board", "features", "pets"]);
    expect(docPath(MAIN, "board")).toEqual(["board"]);
    for (const id of ["features/pets", MAIN])
      for (const view of ["page", "board"] as const)
        expect(parseRoute(docPath(id, view))).toEqual({ page: "doc", id, view });
  });

  it("says where a doc stands: draft, decided, or in the game once a release built it", () => {
    expect(docState(doc("guild"), undefined)).toEqual({ word: "Draft" });
    expect(docState(doc("guild", "decided"), [])).toEqual({ word: "Decided" });
    const releases = [
      release("0.2", [feature(["guild"], "building")]),
      release("0.3", [feature(["arena", "guild"], "done")]),
    ];
    expect(docState(doc("guild", "decided"), releases)).toEqual({
      word: "In the game",
      release: "0.3",
    });
    expect(docState(doc("arena"), releases)).toEqual({ word: "In the game", release: "0.3" });
    expect(docState(doc("shop", "decided"), releases)).toEqual({ word: "Decided" });
  });

  it("sets a doc's status, keeping the rest of the file", () => {
    expect(withStatus("---\nid: g\nstatus: draft\n---\n# G\n", "decided")).toBe(
      "---\nid: g\nstatus: decided\n---\n# G\n",
    );
    expect(withStatus("---\nid: g\n---\n# G\n", "decided")).toBe(
      "---\nid: g\nstatus: decided\n---\n# G\n",
    );
    expect(withStatus("# G\n", "decided")).toBe("---\nstatus: decided\n---\n# G\n");
  });

  it("names a new doc's file from its name", () => {
    expect(docId("  Daily Reward! ")).toBe("daily-reward");
    expect(docId("???")).toBe("");
  });
});
