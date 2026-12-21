---
name: daichi-design
description: Load when drawing this game on its design board (.daichi/design/board/), when putting pictures in a doc, when the user changes something about the game's design, or when writing the game's docs and Direction from the board.
---

# Design: the user sees the game before anyone writes it down

A picture is easier to judge than a doc. So the game is drawn first, on the **design board**, where the user
looks at it, points at any part, comments and taps choices. When they say **This is my game**, the docs and the
Direction are written from the board. Later changes to the board show as "N changes", and the docs follow when
the user asks.

The design board is a board like the release and session boards: the `daichi-board` skill says how boards work
(its key is `design`, its folder `.daichi/design/board/`), and the `daichi-mockups` skill how to make mockups. You
see it as the user does with `daichi board status design` and `daichi show board:design/<item>`.

## Where it shows

Design's **Home** is every doc as a card: **Main design** (`docs/brief.md`, the one page with the pitch, the
pillars and the v0.1 mark, linking out to the rest) and **Rules** first, then every doc by folder, with
search. Each card says Draft, Decided or In the game (a finished release feature lists it under `docs:`). A doc opens
as a **Page** or on the **Board**: the one design board, zoomed in on the items its `**Board:**` line names
(Main design shows the whole board).

## Docs are pages, with their pictures in them

A doc opens in its own tab as a page the user reads and types on, like a Google Doc, with its pictures in
place. What they type saves straight into the markdown; a picture they drop or paste in is saved beside the
doc. **The doc is the truth**: everything that builds the game reads the docs.

- A doc's pictures live beside it, in `images/<doc name>/` (`docs/features/images/pets/` for
  `docs/features/pets.md`), and show where the doc names them: `![What it shows](images/pets/shop.webp)` on a
  line of its own, under the part it illustrates. The words in `[...]` are what the picture shows.
- Show what the words describe: mockups in the game's look, the screens and moments, references the user gave.
  Once a part is built, a shot of the real screen in its place. Keep pictures light: the docs are shared with
  the game (`daichi art fit --max 1600` shrinks a big PNG).

## What a good design board does

- It shows **this** game: its idea, how it plays minute to minute, who you meet, where it happens, how it earns,
  and how it looks, feels, sounds and talks. Real mockups in the game's look, not grey boxes.
- It makes the user's decisions easy: real choices shown as options to tap, open questions asked, nothing
  hidden in long text.
- Every number says where it comes from (a reference's measured number, a platform's published one), or it's
  plainly a guess.
- It starts from what the user gave: their words, the games they studied (`.daichi/reference/`), their docs.

## Guides beside this skill

- `board.md`: drawing the game on the board (a starting shape for the map).
- `docs.md`: writing the docs, the Direction and its recipes from the board (the `docs` job).
- `data.md`: when the board copies or twists a reference's numbers, feel or animation.
- `questions.md`: what the docs cover, area by area.
