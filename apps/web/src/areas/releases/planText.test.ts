import { describe, expect, it } from "vitest";
import type { Board } from "@/generated/Board";
import type { BoardItem } from "@/generated/BoardItem";
import { planText } from "./planText";
import { planStory } from "./visuals";

const items: BoardItem[] = [
  { id: "pic", type: "image", title: "The shop", src: "media/shop.png" },
  {
    id: "sb",
    type: "storyboard",
    title: "Buying",
    panels: [
      { title: "Open", picture: "pic", does: "tap", sees: "The cart rolls in", secs: 2 },
      { title: "Buy", picture: "media/buy.png", does: "wait", sees: "Coins fly" },
    ],
  },
  { id: "q", type: "question", text: "How many pods?", about: "pic", answers: ["3", "5"] },
];
const board: Board = { dir: "plan", items, changed: [], removed: [], planned: false, issues: [] };

describe("planText", () => {
  it("puts the board items a written page names in place", () => {
    const text = planText(
      "Shop",
      board,
      "## Why\nTo buy.\n\n![Mira's cart](board:pic)\n",
      planStory([], []),
    );
    expect(text).toBe(
      "# Shop\n\n## Why\nTo buy.\n\n**Mira's cart**\n\n![Mira's cart](</plan/media/shop.png>)",
    );
  });

  it("tells the sub-plan when no page is written", () => {
    const text = planText("Shop", board, undefined, planStory(items, []));
    expect(text).toContain("**1. Open** (2 s)\n\n![Open](</plan/media/shop.png>)");
    expect(text).toContain("*Player: tap.* The cart rolls in");
    expect(text).toContain("![Buy](</plan/media/buy.png>)\n\nCoins fly");
    expect(text).toContain("How many pods?\n\n- 3\n- 5");
  });
});
