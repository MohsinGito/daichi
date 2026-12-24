---
name: daichi-liveops
description: Load when setting up live ops, writing the liveops adapter, adding a view spec, or changing config the game ships for events, flags and offers.
---

# Live ops

## Files

- `.daichi/adapters/liveops.ts`: functions Daichi runs in a sandboxed child process (players, saves, economy, events).
- `.daichi/sections/liveops/section.json`: views list, adapter path, refresh defaults.
- `.daichi/sections/liveops/views/<id>.json`: view specs Daichi renders.
- `.daichi/sections/liveops/views/<id>.html`: pages you design yourself (see Pages).
- `.daichi/sections/liveops/ideas.md`: panels the game wants but has no data for yet.
- Config that ships with the game (event calendar, flags, offer rotations) is a tuning file of the game,
  `<id>.tuning.json` (the `daichi-config` skill); a `form` widget with that file edits it here too.

## Views

```json
{ "id": "economy", "title": "Economy today",
  "layout": [["stat:gems-in", "stat:payers"], ["chart:gems-flow"]],
  "widgets": { "gems-in": { "type": "stat", "label": "Gems earned", "fn": "economy.gemsIn", "format": "int" } } }
```

Widgets: `stat` (returns a number or `{ value, delta?, spark? }`), `chart` (`kind` line|bar|area, `x`, `y`: rows),
`table` (rows; `columns`, `rowActions` called with `{ row }`), `list` (`{ title, sub?, badge?, image? }`), `timeline`
(`{ title, start, end? }`), `form` (`file` to edit, a content file of the game, with `schema` or the one beside
it: `events.tuning.schema.json` for `events.tuning.json`), `text` (markdown), `action` (`fn`, optional `schema`
for its input, passed as `values`; `confirm`). `fn` names an exported adapter function (`economy.gemsIn`); instead
of `fn` a widget can read `file` + `pointer`. `fields` renames item keys (`{ "title": "name" }`). The schema is
`https://daichi.dev/schema/view.json`.

## Pages

Views (above) are the default: Daichi draws them in its own look, the same as every other tab, so set up and
grow a tab with views. Write `views/<id>.html`, a page you design, only when the user asks for one or for
something views can't show (a map, a calendar, a planner). It is shown in the tab as it is. It runs in a closed frame with no network; the game reaches it only
through `window.daichi`:

- `await daichi.call("economy.today", args, { fresh })` runs an adapter function (read only, cached for the
  section's refresh time; `fresh` skips the cache).
- `await daichi.act("events.schedule", args, { title, confirm, schema })` opens Daichi's preview-then-apply
  dialog and resolves `{ applied, result }`. It is the only way a page changes anything.
- `await daichi.read(path)` reads a project file (JSON parsed); `await daichi.file(path)` gives a picture's URL.
- `daichi.chart(el, rows, { x, y, kind: "line" | "bar" })` draws a simple chart.

Daichi's theme is there as CSS variables (`--bg`, `--surface`, `--line`, `--fg`, `--muted`, `--faint`,
`--accent`, `--ok`, `--warn`, `--bad`, `--chart-1`…`6`, `--radius-card`) with ready classes (`m-card`, `m-grid`,
`m-row`, `m-label` + `m-stat` (a number with its small label), `m-btn` / `m-btn primary`, `m-input`, `m-table`, `m-badge ok|warn|bad`, `m-muted`, `m-faint`).
Users move between games and tabs, so pages look like the rest of Daichi by default: these variables and
classes, small labels, plain words, numbers first. A different style is for when the user asks for one. Pages
sit beside a tab's default pages; they don't replace them. Give pages totals and summaries from the adapter, not raw event
streams. The file name is the page's name in the tab.

## Adapter

Each function takes one argument object
and returns plain JSON. Every call gets `dryRun`; it is `false` only when the user applies an action, so an action
must change nothing while `dryRun` is true and return `{ summary, changes? }`. Reads and previews run sandboxed
(no file writes). `daichi ops check` tests every function; `daichi ops call liveops <fn>` tries one. Data the
game doesn't have yet goes in `ideas.md` as a line.

## Actions

The user runs actions: preview, confirm, apply. Production keys come from the environment.
