# Plan a release

For planning a release into tasks, and updating its tasks when its plan board changes.

Plan from all of the release's plan board; items that read like later ideas stay on it without a task. The plan
is written into the release's folder:

1. `## Exit lines` in `release.md`: what must be true to ship, as checklist lines. A `done when` says how anyone
   can see it's true (`ui:daily` renders `long`, a test passes).
   A number in an exit line needs its source (the docs or the user); without one, name the open question.
2. One task file per session of work under `tasks/`, each with `feature`, a checklist and `touches`
   (content refs: `ui:daily`, `moment:daily.claim`, `actor:chest`, `catalog:gems_100`). Add `after:` only when
   a task really needs another first (Side by side, below). Add the Done card's items to the checklists. Add `directions:` and
   `recipes:` (Directions and recipes, below). A task with something to see also gets its plan page
   (Task sub-plans).
3. A first **Pre-production** task when the release has new things to look at (`preproduction.md`).
4. A last **Tidy** task (`kind: polish`, `after:` every other task): stale docs, dead code, failing lines.
5. `order:` on every task, 1, 2, 3… in the order they should build: each after its `after:` tasks,
   Pre-production first, then groundwork, Tidy last. The Board and the flow show the release in this order.
6. The plan on the plan board (the `daichi-board` skill), so the user reviews it by seeing it, not by reading: each task's
   sub-plan (Task sub-plans), the idea behind each feature, and a `question` for each choice that's theirs to
   make. Show work the way it's usually shown before it's built: a screen as a mockup (or a wireframe when only
   its layout is settled), a flow as a storyboard (a `storyboard` item: its moments in play order), a choice as a `compare`, a level or
   world as a map or sketch, a system as a diagram (notes joined by arrows), art and feel as pictures. Build on
   what's already there; add only what the board doesn't show yet.

## Read the skills the plan touches

Before writing tasks, load the skill of every area the plan touches: the tabs' (`daichi-animation` for characters,
rigs and moves, `daichi-ui`, `daichi-feel`, `daichi-audio`, `daichi-art`, `daichi-play`…) and the directions' own
(`direction-look`, `direction-vfx`, `direction-writing`). The Animation, UI, Feel and Sound skills end with this
game's direction, its recipes and the user's latest decisions. Then the plan splits the work the way each part is
really made, names its real files and refs, and carries what the user already decided, so every agent that builds
a task starts from the same picture.

Groundwork several features stand on (the save, the server, shared rules, the HUD) goes in the `foundation`
feature, built first. If `release.md` has none, `### foundation · Foundation` is added first under `## Features`
(`why:` names its parts), so it's visible in the plan.

## Tasks

A task is a vertical slice for one agent session: rules, server, screens, configs, tests and the docs it changes.
One task per feature is the default; a feature too big for one session splits into two or three slices the player
could see work on their own. Tasks are written with `status: todo`, and the planning session ends with
`daichi done`.

In releases with many features (like the MVP), content is one task per chunk (a world or level band), each
`after:` the systems it uses. A content task's checklist says how the chunk is checked (configs pass, a Scenario
plays through it).

Checklist lines:

```markdown
- [ ] Calendar screen with 7 days · done when: `ui:daily` renders `default`, `claimed`, `long`
- [ ] Claim burst from `recipe:feel/claim-burst` · done when: a Show card of `moment:daily.claim` beside its clip is on the task's corner of the board
```

Checkable evidence: a layout renders its states, a test passes, a catalog entry exists, a file exists. A feel
line is ticked with a Show card of the moment (beside its reference clip) on the task's corner of the board,
so the user plays it there and reviews a picture, not a claim.

## Side by side

Daichi builds as many tasks at once as the plan has room for, up to the number the user set. Two things hold a task
back: its `after:`, and sharing a `touches` with a task being built. So the plan decides how fast the release goes.
Most plans come out as one long line without needing to; shape yours wide where the game allows it:

- **Groundwork first, and small.** What many tasks stand on (shared rules, data shapes, a screen's layout with a place
  for each part) goes in one or two early tasks, so the rest can start together after them.
- **Cut by part of the game, not by layer.** The shop, the journal and the map can build together; "all the rules,
  then all the screens" can't. When several tasks would each change the same screen or config, give each its own
  piece (its own component, its own file), made ready by the groundwork, and name that piece in `touches`.
- **`after:` is for what a task can't start without**, a thing the other one makes. A nicer order is `order:`. Name the
  nearest task only, not everything before it.
- **`touches` on every task**, all it changes. Code with no content ref is named by its folder (`src/server`). A task
  with none builds alone, which is right for Tidy and for little else.

`daichi task list --release <release>` ends with the rounds your plan makes and the most that build at once. Look at it before you finish:
for each long line, ask whether the later task really needs the earlier one. Work that truly is one line stays one;
don't split a task thinner than something the player could see just to fill a round.

## Directions and recipes

Each task names the directions its work touches, so the build loads their skills, and the recipes it builds,
when the game has them (`daichi recipe list` shows what exists, with each recipe's effort):

```yaml
directions: [feel, vfx, animation]
recipes: [feel/run-attack, feel/crit]
```

A recipe makes its task precise: its steps become the checklist lines, and its effort decides where the work
goes. Where there is no recipe yet, the direction's skill is the reference.

| Effort | Where the work goes |
|---|---|
| **light** | Rides along in the task that builds the mechanic. |
| **solid** | Its own checklist lines in that task, naming the recipe. |
| **showpiece** | Its own task, `after:` the one that makes the mechanic work: a fresh session whose only job is that moment, built next to the reference clip. |

What another tab makes for a task (its images, a character's moves, feel, screens) goes in the same
checklist, tagged with that tab: `[art]`, `[animation]`, `[feel]`, `[ui]`. Each tab lists the task's open
items as requests, the user can have its agent make one there, and that agent ticks it; the build then integrates
what the ticks name. Name the thing an item makes (its ref), so the tabs and the build find it:

A tagged item starts with a short name and a colon (the request card's title), then what it needs (its
description): `Hero moves: idle, run, slash and hit`.

```markdown
- [ ] [animation] Hero moves: idle, run, slash and hit on `character:hero`
- [ ] [ui] Shop screen: three offer cards with their badges · done when: `ui:shop` renders `default`, `long`
- [ ] Hero fights in the arena with its moves and hit feel · done when: test `arena.test.ts` passes
```

A request makes its own art: an `[animation]` item draws its character when the game doesn't have it yet, a `[ui]`
item its icons and panels (from the approved pre-production pictures when there are some), a `[feel]` item its textures, so that art doesn't get an `[art]` item of its own. `[art]` is for art that is the thing itself (a background, a set
of item icons the game shows). Sounds and music are not requests: the task makes them itself, as untagged items
(`daichi gen`, as the audio skill says). The integration stays untagged.

Each tagged item gets a small sketch, its card's picture in the tab: an SVG at `tasks/<task-id>/<n>.svg` beside
the task file (`n` as `daichi task show` numbers it; it prints the path). A quick drawing of the thing itself (the
dragon's silhouette, the map's regions, the burst's shape, the sound's rhythm), not a label or an icon set.
`viewBox="0 0 160 120"`, no fixed size, only shapes (no text, images, scripts or links), under 12 KB. Colours:
`currentColor` for lines and the theme's `var(--iris)`, `var(--accent)`, `var(--warn)`, `var(--bad)`, `var(--info)`
and `var(--muted)`, so it reads in dark and light.

The line is the card; the full request goes in `tasks/<task-id>/<n>.md` beside the sketch: everything the
tab's agent needs to make it without reading the plan (what it is and what it is for, its parts and states,
sizes, what sits on or around it, the look from Direction, what not to copy), then `## References`, one per
line with what to take from it. A reference is a project-relative file or folder (a folder shows its images)
or a ref:

```markdown
## References

- .daichi/reference/<source>/ui/<screen>/ — the layout and parts to match
- art:ui/dialogue — same frame and palette
```

## Task sub-plans

When the user opens a task, its Plan tab is a page they read top to bottom before it's built. You write
that page: `tasks/<task-id>/page.md` beside the task file (markdown). Its pictures live on the plan board,
so each task with something to see has one `group` there holding its pictures, and the page shows them
where you name them: a line that is only `![caption](board:<item id>)` draws that item in place (the caption
is its heading; leave it empty when your own heading already says it). It must be an item in the task's
group. Write it for the user, not the builder: plain words, short, no file names or refs. A good page:

- **What you'll get**: one sentence of what the player gets, then a few lines of how it plays.
- **Each screen or moment** in the order the player meets it: a heading, what happens there in a line or
  two, what makes it right (a short list), then its picture (a mockup or wireframe, a storyboard, an image
  or sketch). Between two, a line of what the player does to get to the next ("taps continue").
- **Your call**: each `question` (with `answers` to tap) or `compare` for the user, embedded where it
  matters, right under the picture it's about.

Under each picture the user can mark it "This is it" or "Not like this", or say what to change; for a
picture with `shows` (`daichi board add --shows ui:dialogue`), the game's own screen sits beside it (once
built, what got built). Marks, answers and picks land on the board items, and their words on the task as
comments naming the item, where you read them. An HTML mockup takes taps on the page (its own buttons and
scripts work), so the user can try the idea before it's built: when a still wouldn't show a new screen or
mechanic, make its first picture one they can tap through (the `daichi-mockups` skill). When the plan
changes, change the page with it. Without a page, Daichi draws a plainer one from the group itself.

The task's `from:` names the group (its build reads everything inside it). Tasks that build the same screens
(their screens, then the logic behind them) share one group; a picture lives once on the board, in one group,
and when the screen changes, that item changes, never a copy. A task with nothing to see (code, server, tests,
tidy) gets no group; don't make one to fill the space. Lay the groups out side by side in build order, so the
whole board still reads as the release.

## Update tasks

When the board changes after tasks were made, the user may ask you to update them. Edit the tasks directly:
add, change or drop them, and keep their sub-plans right (Task sub-plans). A task an agent is building now doesn't change under it: add a comment instead
(`daichi task comment <task> "…"`). Done tasks stay as they are: a change to done work is a new task.

