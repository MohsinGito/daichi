---
name: daichi-art
description: Load for mockups, concept art, icons, panels, backgrounds, sprites, character paintings, rig parts and edits. Covers references, image files, Art tab versions and sprite sheets.
---

# Art

Follow the image instructions in your brief. For game art, read `direction-look` and the skill for the
destination (`daichi-ui` for screens and icons, `daichi-animation` for characters). Use the game's references.
Check the subject, style, size, transparency and placement before using an image.

## When you are both the coding agent and the art agent

Use your own image generation and editing tools here, including for redraws, mockups and character parts.
Skip the separate-agent steps below. Save ordinary images directly where they belong and pack game assets
as described under Pack. You don't need to create a request just to generate an image.

For an Art tab request or a task that needs an `art:<id>` reference, keep its version history. Read
`request.md` and view the images in `reference/`. Use `daichi art new` only if the request is missing and
`daichi art redraw` to open a new version when changing existing results. Generate the named PNGs yourself
in `.daichi/art/<id>/results/v<n>/` for the current version. Leave older versions intact.

## When a separate art agent draws for you

Use it for restyling, redrawing to fit a shape, filling what's hidden and matching a painting. Scripts that
cut or warp images can leave seams. Use them when the art agent can't do the job or the user asks, and say why.

1. **Request:** `daichi art new <id> --title "…" --prompt "…" [--size WxH] [--for ui:shop] [--ref <image>]…`
2. **Send:** `daichi art start <id> --wait` (the art agent draws in the running app; references go to it as images).
3. **Look:** it prints the images. Wrong subject, style, size, alpha or placement:
   `daichi art redraw <id> "<only what changes>"`, then `daichi art start <id> --wait` again.
4. **Use:** `daichi art use <id> --to <folder> [--key]`, then the step that makes it part of the game (below).

`daichi art wait <id>` returns after about 100 s with exit 3 while the art agent is still drawing; run it again.
`daichi session wait` waits for every agent you started. Exit 1 means the drawing failed: the art agent's
session (`daichi session list`) says why. A request started twice draws twice.

`daichi art stop <id>` stops a drawing (what it made stays); `daichi session tell <session> "…"` passes a small fix
mid-run. `daichi session show <session>` prints its transcript; `daichi session stop` stops agents you started.

## Files

- `.daichi/art/<id>/request.md`: frontmatter (`id`, `title`, `size`, `slot`, `version`, `status`) and the brief.
- `.daichi/art/<id>/reference/`: images the art agent must see. `daichi art ref <id> <image>…` adds more.
- `.daichi/art/<id>/results/v<n>/`: generated images, one folder per version. These are the history the user
  compares, so they stay as returned.
- Final images go to the game's images folder (`project.json` `assets.images`, e.g. `public/assets/PNG`) as
  loose PNGs in a folder per kind, where screens, actors and the kit's slices point at them (`ui/gem.png`). The Art tab
  groups the game's art by its folders: `ui/`, `icons/`, `characters/`, `props/`, `backgrounds/`, `tiles/`,
  `effects/` (subfolders are fine: `icons/gear/`); art in other folders shows as Other. Characters keep their
  rig art in `.daichi/characters/<id>/`.
- The game draws them from **sprite sheets** packed from those folders (`assets.sheets`, default `SpriteSheets`
  beside the images folder): see Pack.

## Requests

One request covers one subject or one set that must match (a sheet of icons, a set of
portraits). Keep everything one look needs in one request. A separate art agent gets no
Direction, docs or game context: only this request, its references and where to save.

**Keep the brief short and loose.** Say what to draw and what it's for; let the references carry the style.
When a reference shows the look, "match the drawing style of reference/x.png" beats any list of rules: long
lists of colours, line weights and "avoid…" lines over-steer the model and the result drifts from the
reference. Add a line only for what the references can't show. For example:

```md
# Store badges
For offer cards, readable small. Match the drawing style of reference/kindling.png.

- badge_hot.png: transparent. A badge with a flame. No text.
- ribbon_corner.png: transparent. A corner ribbon. No text.
```

- Lines `- name.png` name the files (simple names, no folders); the art agent saves exactly those.
- Say in `Return:` how much to make before stopping: every file (the default), or only some first (e.g. "only
  hero.png first, so the user can check the style; stop after it"). The art agent stops where the request says,
  so a big set you want checked early names its first files; the rest go in a redraw once the user is happy.
- Name every reference's role: **style**, **layout** (where things go), **identity** (who this is) or **edit
  target** (change this image). A guide is layout only: say "don't draw its lines or labels".
- The Look card's style anchors are in `.daichi/direction/look/`; the brief's 1–2 goldens can be attached as
  references too.
- A reference game the user studied is in `.daichi/reference/<id>/`.
- Transparent background is for anything placed over the game. Models without alpha get "one flat colour not in
  the palette" instead; `--key` removes it on use.

## Slots

UI art fills a slot (`--for ui:shop`): the request gives the pixel size and what sits on top of it. A panel or
button that will be 9-sliced needs flat, even edges and corners that read at any size.

## Redraw

`daichi art redraw <id> "<change>"` bumps the version and keeps the old one. It takes only what changes, not the
whole brief. Each redraw costs money and minutes.

## Pack

Loose PNGs are the source; sprite sheets are what the game loads (one download and one texture for a whole
kind instead of a file per image). So:

1. **Place:** save directly to `<images folder>/<kind>` or copy a request's results with
   `daichi art use <id> --to <images folder>/<kind> [--key] [--trim] [--max <px> | --square <px>]`.
   Names are lowercase snake_case (`btn_gold.png`). `daichi art fit <png>…` does the same trim and resize to
   files already in place.
2. **Pack:** `use` into the images folder repacks the sheets it feeds; after other changes run `daichi art pack`.
   One sheet per top-level folder, so one per kind; `<images folder>/sheets.json` groups folders differently
   (`{"sheets": [{"name": "ui", "dirs": ["ui", "hud"]}, {"name": "vfx", "dirs": ["vfx"], "trim": true}]}`;
   `trim` suits art nothing places by its canvas, not 9-slices). Folders it doesn't list stay loose files:
   big opaque backgrounds belong there. `daichi art sheets` shows each sheet's frames, pages, fill and whether
   it's out of date.
3. **Draw from the sheet:** game code loads each sheet once in `preload`,
   `this.load.multiatlas("ui", "assets/SpriteSheets/ui.json", "assets/SpriteSheets/")`, and draws a frame by
   its path without `.png`: `this.add.image(x, y, "ui", "ui/gem")`. (In a game on `@daichi/runtime`,
   `loadSheets(this, content)` loads them all, and layouts, slices and actors name `ui/gem.png`.) A production build leaves the packed loose PNGs out, so code
   loads them from the sheet.

A slice image gets its own file (with insets), `kit/slices/<folder>/<id>.slice.json` (under
`.daichi/content/kit/` in a game on `@daichi/runtime`).

## Characters

A character's look starts with its **master**, made here or by the animation request that needs it: request `characters/<char>/master` with the user's images (identity, style); one `master.png`,
full body, in the approved design's pose when there is one. When the user is happy with it, use it with
`--to .daichi/characters/<char> --key`, then `daichi anim style <char>`. Pieces, look sheets and outfits are the
animation section's work, not this tab's.

## The art agent: drawing a request

When the task is to draw a request (the `generate` job), you are the drawer. Read `request.md`; the reference
images are attached. Make the images the way your task's "Making images" says (your built-in image generation,
or `daichi gen image` when Settings sends images to a picture service). Save exactly the files it names, as PNG, into the `results/v<n>/` folder the task names; real transparency
when it asks. The asker judges what the model drew, so hand it over as drawn rather than resized, recoloured or
redrawn with code. If you can't make an image, say which and why.

## The art agent: changing an image

When the task is to change an image (the `change` job), the user asked it in the Art tab with the image open:
you are talking to them directly. Start from that image (attached, or at the path the task names) and change only
what they asked; everything else stays as it is. Save to the `results/v<n>/` path the task names; a later ask in
the same chat names its own new version, so the older ones stay for the user to compare. Say in a line what you
changed.

## Learning

`daichi direction learn look "<line>"` records general look feedback from the user. This game's look and its
recipes are the `direction-look` skill.

## For a task

A release task can ask the Art tab for images: checklist items tagged `[art]`, listed in the tab as not made yet.
`daichi task requests art` lists them as `<task> <n>`; `daichi task show <task> <n>` prints one, and `daichi task show <task>` the whole task, which gives the context: what the build does with the art and
what the other tabs make. Other tabs' requests draw the art they need themselves (an `[animation]` item its
character, a `[ui]` item its icons), so an `[art]` item is art that stands on its own. Ticking it with evidence (`art:<id>`, `character:<id>`, the
used files) is `daichi task tick <task> <n> --evidence "…"`. That tick moves the task on and puts the request up for
the user to check and approve.

A release's **Pre-production** task (`kind: preproduction`) settles the release's look before anything is built:
a mockup of each new screen (the whole screen as it will look in the game, at the design size, with real labels and
numbers), each new character's master, and anything else the release draws from. The screens go in one request,
`mockups/<release>` with one `<screen>.png` per screen; masters go where they always do.
Mockups are direction: they stay in the Art tab and never go into the game's assets. Later tasks name these
pictures in their references and draw from them, so the game looks like what was approved.
