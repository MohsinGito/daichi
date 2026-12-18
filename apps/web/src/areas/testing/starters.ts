/*
 * Testing's starters: ready-made asks for a run, as cards on Home's Start page. A card sends its
 * words to the plan agent the same as typing them would. The pictures are app assets
 * (`cards/<id>.svg`).
 */

const ART = import.meta.glob<string>("./cards/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

export type Starter = { id: string; name: string; summary: string; ask: string };

export const STARTER_GROUPS: { label: string; big?: boolean; starters: Starter[] }[] = [
  {
    label: "Whole game",
    big: true,
    starters: [
      {
        id: "whole-game",
        name: "Full game check",
        summary: "Every screen and flow, start to end",
        ask: "Test the whole game, start to end: every screen, flow and feature in the game plan, on each of the game's screen sizes. Look for bugs, things that look broken, and spots where a player gets stuck.",
      },
      {
        id: "first-time",
        name: "First-time player",
        summary: "First launch, tutorial, first minutes",
        ask: "Play as someone who has never seen the game: first launch, the tutorial and the first few minutes. Find where a new player gets confused, stuck or bored, and anything that breaks.",
      },
      {
        id: "long-play",
        name: "Long play",
        summary: "Many levels, coming back, lots of stuff",
        ask: "Play long sessions: many levels in a row, closing and coming back, lots of currency and items. Look for things that break or slow down over time, numbers that go wrong, and progress that goes missing.",
      },
    ],
  },
  {
    label: "Before a release",
    starters: [
      {
        id: "new-release",
        name: "New release check",
        summary: "What changed, and what it could break",
        ask: "Test what changed since the last release (its tasks in Releases, and the game's history), then the main flows around those changes, to catch anything they broke.",
      },
      {
        id: "quick-check",
        name: "Quick check",
        summary: "A few short tests for anything clearly broken",
        ask: "A quick check before sharing the game: start it, play the main loop once and open every main screen. Only a few short tests, looking for crashes and anything clearly broken.",
      },
    ],
  },
  {
    label: "One area",
    starters: [
      {
        id: "screen-sizes",
        name: "Every screen size",
        summary: "Spilling text, overlaps, hard-to-reach buttons",
        ask: "Open every screen on each of the game's screen sizes. Look for text spilling out, things overlapping or cut off, and buttons too small or hard to reach.",
      },
      {
        id: "feel",
        name: "Game feel",
        summary: "Controls, timing, feedback and effects",
        ask: "Play the core moments and check how they feel: controls, timing, feedback, sounds and effects. Save clear problems (input that lags, a hit with no feedback, a jarring jump), not matters of taste.",
      },
      {
        id: "shop",
        name: "Shop & money",
        summary: "Earning, spending, prices and rewards",
        ask: "Test the economy: earning, spending, prices, rewards and purchases. Look for wrong numbers, things you can buy twice or can't buy, and currency that goes negative or disappears.",
      },
      {
        id: "saving",
        name: "Saving & progress",
        summary: "Close, reopen, and nothing is lost",
        ask: "Test saving and progress: close and reopen mid-level, after buying, after levelling up. Look for lost progress, wrong levels, and things that unlock twice or never.",
      },
    ],
  },
];

/** A starter's card picture, if it has one. */
export function starterArt(id: string): string | undefined {
  return ART[`./cards/${id}.svg`];
}
