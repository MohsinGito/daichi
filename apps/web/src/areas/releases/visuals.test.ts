import { describe, expect, it } from "vitest";
import type { Board } from "@/generated/Board";
import type { Task } from "@/generated/Task";
import { planStory, subPlan, taskVisuals, writtenParts } from "./visuals";

const board = {
  dir: ".daichi/releases/v0-2/plan",
  items: [
    { id: "dialogue", type: "mockup", src: "mockups/dialogue.html", shows: "ui:dialogue" },
    { id: "idea", type: "note", text: "later" },
  ],
} as unknown as Board;
const thumbs = { dir: "thumbs", shots: { "dialogue@default.iphone-15": 1 } };
const task = (patch: Partial<Task>): Task =>
  ({ from: [], touches: [], checklist: [], status: "todo", ...patch }) as unknown as Task;
const items = [
  { text: "Dialogue screen", doneWhen: "`ui:dialogue` renders `default`", done: false },
  { text: "Lint clean", doneWhen: "`daichi check --gate` passes", done: false },
];

describe("task pictures", () => {
  it("points at the board picture, the built screen once built, and nothing when there's nothing to see", () => {
    const planned = taskVisuals(task({ checklist: items as Task["checklist"] }), board, thumbs);
    expect(planned.items.map((v) => v?.key ?? null)).toEqual(["board:dialogue", null]);
    expect(planned.top.map((v) => v.key)).toEqual(["board:dialogue"]);

    const built = taskVisuals(task({ status: "review", from: ["dialogue"] }), board, thumbs);
    expect(built.top.map((v) => v.key)).toEqual(["game:dialogue@default.iphone-15"]);

    expect(taskVisuals(task({ from: ["idea"] }), board, thumbs).top).toEqual([]);
  });
});

describe("sub-plan", () => {
  it("takes a group with what's inside it, the arrows between and the questions about them", () => {
    const plan = {
      dir: "p",
      items: [
        { id: "grp", type: "group", at: [0, 0], size: [800, 500] },
        { id: "a", type: "image", at: [40, 60], size: [200, 360] },
        { id: "b", type: "image", at: [300, 60], size: [200, 360] },
        { id: "far", type: "image", at: [2000, 60], size: [200, 360] },
        { id: "ab", type: "arrow", from: "a", to: "b" },
        { id: "bfar", type: "arrow", from: "b", to: "far" },
        { id: "q", type: "question", about: "far", at: [2000, 500] },
        { id: "qa", type: "question", about: "a", at: [900, 0] },
      ],
    } as unknown as Board;
    expect(subPlan(plan, ["grp"]).map((i) => i.id)).toEqual(["grp", "a", "b", "ab", "qa"]);
    expect(subPlan(plan, ["far", "b"]).map((i) => i.id)).toEqual(["b", "far", "bfar", "q"]);
    expect(subPlan(plan, ["gone"])).toEqual([]);
  });
});

describe("plan page", () => {
  it("tells the sub-plan in the order the player meets it, with its questions and choices", () => {
    const items = [
      { id: "grp", type: "group", title: "Daily gift", at: [0, 0], size: [1200, 700] },
      { id: "popup", type: "mockup", at: [40, 60] },
      { id: "home", type: "mockup", at: [400, 60] },
      { id: "coins", type: "storyboard", at: [760, 60] },
      { id: "go", type: "arrow", from: "home", to: "popup", label: "taps the gift" },
      { id: "then", type: "arrow", from: "popup", to: "coins", relation: "leads to" },
      { id: "what", type: "note", by: "agent", text: "A gift each day", at: [40, 600] },
      { id: "mine", type: "note", by: "user", text: "Make it sparkle", at: [400, 600] },
      { id: "q", type: "question", about: "popup", text: "Seven days?", at: [40, 500] },
      { id: "big", type: "question", text: "Day 7 prize?", at: [760, 500] },
      { id: "pick", type: "compare", at: [0, 900] },
    ] as unknown as Board["items"];
    const story = planStory(items, ["grp"]);
    expect(story.title).toBe("Daily gift");
    expect(story.steps.map((s) => s.item.id)).toEqual(["home", "popup", "coins"]);
    expect(story.steps.map((s) => s.next ?? null)).toEqual(["taps the gift", "leads to", null]);
    expect(story.steps[1]?.questions.map((q) => q.id)).toEqual(["q"]);
    expect(story.says.map((i) => i.id)).toEqual(["what"]);
    expect(story.yours.map((i) => i.id)).toEqual(["mine"]);
    expect(story.calls.map((i) => i.id)).toEqual(["big", "pick"]);
  });

  it("reads left to right, top to bottom where no arrow says, and survives a loop", () => {
    const items = [
      { id: "c", type: "image", at: [0, 700] },
      { id: "b", type: "image", at: [500, 20] },
      { id: "a", type: "image", at: [0, 0] },
      { id: "ab", type: "arrow", from: "a", to: "b" },
      { id: "ba", type: "arrow", from: "b", to: "a" },
    ] as unknown as Board["items"];
    expect(planStory(items, []).steps.map((s) => s.item.id)).toEqual(["a", "b", "c"]);
  });
});

describe("writtenParts", () => {
  it("cuts a written plan page into its words and the board items it shows", () => {
    const page =
      "# Fights\n\nYou tap an attack.\n\n![The fight](board:fight)\n![](board:boss-hp)\nThen you win.";
    expect(writtenParts(page)).toEqual([
      { key: "w0", text: "# Fights\n\nYou tap an attack.\n" },
      { key: "i4", id: "fight", caption: "The fight" },
      { key: "i5", id: "boss-hp", caption: "" },
      { key: "w6", text: "Then you win." },
    ]);
  });
});
