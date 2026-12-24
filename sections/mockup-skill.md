---
name: daichi-mockups
description: Load to make a mockup or a storyboard: a screen or a moment of the game, made to look at and talk about before it's built (a release's plan board, a session's board, pre-production).
---

# Mockups and storyboards

A mockup shows the user one screen or one moment of their game, so they can see the idea and change it before
anyone builds it. It's for looking at and talking about, never shipped. A **storyboard** is a moment told as panels
in the order the player lives through them: a `storyboard` board item (the `daichi-board` skill), with a mockup,
picture or nothing yet as each panel's picture.

## Paint the whole screen

Make most mockups as one finished picture of the whole screen or moment. Use the game's art and Look as
references. Follow your brief and `daichi-art` to generate it here or have a separate art agent paint it.
Put the picture on the board and wrap it in an
HTML mockup only when it needs to move or carry a choice (paint the picture, then lay the clickable parts over it).
If image generation is unavailable or fails, use the ways below.

Wireframes and diagrams are the exception: they show structure, so plain shapes in the game's colours are
the right look. They suit a session's board, where an idea is still being thought through.

## Pick what fits (when you make it yourself)

| Game or mockup | Best starting point |
|---|---|
| Game menus, inventory, shop screens | HTML + CSS |
| Cards, chess, quizzes, simple puzzles | HTML + CSS + JavaScript; optional SVG artwork |
| A flat illustration of a game screen | SVG |
| Moving characters, platformers, arcade games | HTML Canvas + JavaScript |
| A wireframe, a flow or loop diagram, a map of screens, a small chart | SVG, plain shapes and few words |

## How Daichi shows it

- One file per mockup: `.html` (HTML, CSS, JavaScript, Canvas) or `.svg`. Everything is inside the file:
  styles, scripts, drawings, pictures as `data:` URLs. Daichi shows it in a closed frame with no network,
  so anything loaded from outside (fonts, CDNs, images by URL, `fetch`) doesn't appear.
- Make it at the game's size (`.daichi/project.json` `devices`, else portrait 390×844) and give the board item that
  `size`. It should fill that size without scrollbars.
- Moving mockups loop on their own; they get no game input. On a task's plan page the user can tap an HTML
  mockup, and its own buttons and scripts work there: a flow they can tap through (open the popup, claim the
  gift) lets them try the idea before it's built.
- An SVG has a `viewBox` and no script (it's shown as a picture).

## The look

A mockup should look like the user's game, so they react to the idea and not to placeholder boxes. Use the first
of these that works:

1. **A generated picture** of the finished screen or moment, as above.
2. **The game's real art** from its assets, the Assets tab or the Look in `.daichi/direction/look/`.
3. **Drawn stand-ins**: shapes, colour and type in the game's palette and fonts when even those are open.

When you hand the board over, say in a line which you used and why if you needed a fallback.

## Start from the game's Look and UI

The game's look lives in its Look and UI directions: load the `direction-look` skill and the UI direction at the end of `daichi-ui` before
a mockup, so every mockup looks like the game and like each other (their recipes say how buttons, panels,
monsters and places look, with pictures marked "this is it").

Pictures inside a mockup count toward its size: shrink each one to the size it shows at.

## The user talks back through it

On a board the user can open an HTML mockup and click any part of it, or highlight words, to leave a note on
exactly that part. The note reaches you naming the element (its CSS path and words). Parts with clear words
and an `id` are easier for both of you to talk about.

When a choice is easier to show than to ask, put it in the mockup: wrap the options in an element with
`data-daichi-ask="<the question>"` and mark each option with `data-daichi-answer="<answer>"` (add
`data-daichi-many` to allow more than one). Daichi keeps the user's pick: picked options get `data-picked`
(style it so the pick shows), and `daichi board status` lists it on the item (`picked for "…": …`).

## See your work

`daichi show board:<board>/<item>` draws a board's mockup to a PNG, so you can look at it the way the user
will.
