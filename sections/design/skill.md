---
name: mosim-design
description: Load when drawing this game on its design board (.mosim/design/board/), when putting pictures in a doc, when the user changes something about the game's design, when writing the game's docs and Direction from the board, or when writing or updating the game's page (.mosim/design/page/).
---

# Design: the user sees the game before anyone writes it down

A picture is easier to judge than a doc. So the game is drawn first, on the **design board**, where the user
looks at it, points at any part, comments and taps choices. When they say **This is my game**, the docs and the
Direction are written from the board. Later changes to the board show as "N changes", and the docs follow when
the user asks.

The design board is a board like the release and session boards: the `mosim-board` skill says how boards work
(its key is `design`, its folder `.mosim/design/board/`), and the `mosim-mockups` skill how to make mockups. You
see it as the user does with `mosim board status design` and `mosim show board:design/<item>`.

## The page: the game from start to end

Design opens on **the game's page**: the whole game in the order a player lives it, one chapter per stop
(the first minutes, the first session, each world, what comes later). Each chapter says what happens, what
is in it and how much of that is built, and gives the user **checks**: one thing to play, with what to look
for, and two buttons (**Looks right**, **Something's off**). The user reads this instead of the docs, so it
has to be true. You write it in `.mosim/design/page/` (`page.md` beside this skill has the format);
`mosim design page` shows it as Mosim draws it, with the user's marks and their words.

Beside Home, Design has **Docs** (every doc, with search), **Rules** and **The game board**.

## Docs are pages, with their pictures in them

A doc opens in its own tab as a page the user reads and types on, like a Google Doc, with its pictures in
place. What they type saves straight into the markdown; a picture they drop or paste in is saved beside the
doc. **The doc is the truth**: everything that builds the game reads the docs.

- A doc's pictures live beside it, in `images/<doc name>/` (`docs/features/images/pets/` for
  `docs/features/pets.md`), and show where the doc names them: `![What it shows](images/pets/shop.webp)` on a
  line of its own, under the part it illustrates. The words in `[...]` are what the picture shows.
- Show what the words describe: mockups in the game's look, the screens and moments, references the user gave.
  Once a part is built, a shot of the real screen in its place. Keep pictures light: the docs are shared with
  the game (`mosim art fit --max 1600` shrinks a big PNG).

## What a good design board does

- It shows **this** game: its idea, how it plays minute to minute, who you meet, where it happens, how it earns,
  and how it looks, feels, sounds and talks. Real mockups in the game's look, not grey boxes.
- It makes the user's decisions easy: real choices shown as options to tap, open questions asked, nothing
  hidden in long text.
- Every number says where it comes from (a reference's measured number, a platform's published one), or it's
  plainly a guess.
- It starts from what the user gave: their words, the games they studied (`.mosim/reference/`), their docs.

## Guides beside this skill

- `page.md`: writing the game's page (the `page` job), and keeping it true as the game is built.
- `board.md`: drawing the game on the board (a starting shape for the map).
- `docs.md`: writing the docs, the Direction and its recipes from the board (the `docs` job).
- `data.md`: when the board copies or twists a reference's numbers, feel or animation.
- `questions.md`: what the docs cover, area by area.
