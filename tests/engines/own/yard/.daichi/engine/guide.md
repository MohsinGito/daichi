# Paper

A Paper game runs in a worker: `paper/page.js` makes the canvas, `paper/stage.js` has the things, the time and the drawing.
The game puts things on the stage with `stage.add(name, { x, y, w, h, color })`; places are middles, in px of a 480×270 picture.

- Numbers: `src/<id>.tuning.json`. The worker gets them through its `tune` answer, so read them where they are used.
- A Scenario or an Action is a file without `run`; the game does it in `stage.answers`, and `.daichi/game/link.ts` says which.
- Nothing in the page can reach the game but `paper.ask(what, …)`.
