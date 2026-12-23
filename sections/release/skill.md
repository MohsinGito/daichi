---
name: daichi-release
description: Load when adding a new release, planning a release into tasks, building, fixing or reviewing a task (.daichi/releases/<id>/tasks), or when the user asks you to start tasks or run (drive) a release for them.
---

# Releases

The game ships one release at a time. A release has features (what the player notices); a release plan turns
them into tasks; each task is one session of work with its own checklist.

## Files

- `.daichi/releases/<id>/release.md`: frontmatter `id` (`v0-3`), `version` (quoted: `"0.3"`), `name`, `phase`,
  `kind` (`client` or `content`), `status`. Body: `## Goal`, `## Exit lines`, `## Features`, `## Notes`.
- Features are blocks under `## Features`:

  ```markdown
  ### daily · Daily login calendar
  why: A reason to come back tomorrow.
  docs: gdd/retention, economy
  board: home, chest
  ```

  `board:` names the design board groups or items the feature builds (`daichi board status design`, the docs'
  `**Board:**` lines). Keep it when you edit.

- `.daichi/releases/<id>/tasks/<task>.md` (the task id is unique across all releases, e.g. `v0-3-preproduction`): frontmatter `id`, `title`, `kind` (feature, preproduction, polish, fix,
  content, art, tech: an icon; `preproduction` also holds the tasks after it until the user approves), `feature` (a feature id), `after` (task ids that must be built first), `order` (its place
  in the build, 1 first), `status`
  (todo, building, review, done), `touches`. Body: `## Why`, `## Checklist`. Daichi writes `status`,
  `sessions`, `cost` and `step`.
- `.daichi/releases/<id>/tasks/<task>/page.md`: the task's Plan tab, a page you write for the user (`plan.md`,
  Task sub-plans).
- `.daichi/releases/<id>/log.md`: one line per accepted task (Daichi writes it from your final note).
- `.daichi/releases/<id>/plan/`: the release's plan board (below). A task's `from:` names the board items it
  comes from; its build reads them.

`daichi release list` lists the releases in roadmap order. `daichi release new "v0.6 Events" [--goal "…"]
[--phase …] [--kind client|content] [--after v0-5]` adds one (folder, `release.md`, a place on the Roadmap);
then fill its `release.md` and its plan board. `daichi task list` lists a release's tasks. `daichi task new "<sentence>"` adds a task, `daichi task untick` undoes a tick,
`daichi task comment` leaves a note on a task.

When the user asks, you can start and look after tasks yourself: `daichi task run <task>…` puts an agent on each,
`daichi release run <release>` builds the whole release, and `daichi release status` says what it needs (`drive.md`).

## Plan board

Above a release's tasks sits its plan board, where the user and you think about the release before (and while)
it's built: the whole board is what the release is about. Everything about boards (what goes on them, item
fields, layout, reading what the user means) is the `daichi-board` skill.

## Guides

Beside this skill. Open every guide that fits your job before you start; one job often needs more than one.

| Guide | Open it when |
|---|---|
| `plan.md` | planning a release into tasks, or updating its tasks after the board changed: exit lines, task files, checklists, tagged items, task plan pages |
| `preproduction.md` | the release has new things to look at (screens, characters, effects), or you're building its Pre-production task |
| `reskin.md` | the release has `skin:` in its frontmatter |
| `build.md` | building or fixing a task |
| `drive.md` | the user asks you to run a release for them: start its tasks, answer their agents, review and accept |

## Checks

`daichi check` runs the free checks (schema, refs, lint; `--gate` adds the game's typecheck, tests and build). When you
finish after changing code, Daichi builds the game; if it sends a note that the build failed, fix it and run
`daichi done` again.

## Handoff

Daichi decides when a session hands off: when your context is too long, its note asks for a handoff and says where
the note goes; then run `daichi handoff` (not `daichi done`), and a fresh session goes on from it. Daichi
commits when the user accepts the task.
