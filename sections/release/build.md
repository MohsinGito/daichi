# Build a task

For building or fixing one task.

The task is the unit the user reviews and accepts. Items tagged `[art]`, `[animation]`… may already be made from their tabs: `daichi task show` prints their
evidence (what was made), so build on that. `daichi task requests [<tab>]` lists every task's tagged items. One still open is part of this task like any other item; the tab's skill says how to make it. The checklist
(`daichi task show <task-id>` numbers the items) is how the user sees progress: a finished item is ticked with `daichi task tick <task-id> <n> --evidence "<what you made or how you saw it work>"`. The Done card in the brief lists what the game expects every feature to ship with. The feature's economy
(its currencies, rewards, costs, unlocks, curves) comes from the docs and lives where the game keeps its numbers (`.daichi/content/economy/` in a game on `@daichi/runtime`, where the Economy and Progression tabs show it).

A task that changes a mechanic, a number or a screen flow updates the docs it changed, in the same task. A `decided` doc it changes shows in the task's review as a
doc diff; accepting the task accepts it.

The brief names the skills of the directions the task touches (`daichi-feel`, `direction-look`…): this game's own look and
feel, its recipes and the user's latest decisions; load each when you work on its part. A task's recipes are
listed in the brief and by `daichi task show`; start from each recipe's board (`daichi board status
recipe:<card>/<id>`), build next to the reference (`daichi show clip:<file>` has its frames), and name the recipe in the file
you build (`"recipe": "feel/run-attack"`, a layer's `"step"`), so Daichi knows what was made from what. Keep the
recipe's `made` (how it's built) true to what you built.

Other agents may be building other tasks of the release in this same folder (`daichi task list --status building`
names them). Keep to your task's part, leave their half-done files alone, and read a shared file again right before
you change it.

The task ends with a short note in everyday words (2–3 lines) on what changed for the game; Daichi puts it in `log.md`.

