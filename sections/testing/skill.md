---
name: daichi-testing
description: Load when planning, playing or fixing a test run in `.daichi/tests/` (the Testing tab).
---

# Testing: agents play the game, the user fixes in the morning

The user hands over the game and says what to test. A **plan** agent splits that into small tests, **play**
agents play them one after another (often through the night, up to 10 at once), then a **sort** agent checks
each problem they found and writes the fix plan, and the user presses **Start fixing**, which starts **fix**
agents, one per fix, in order: one at a time within a lane, and as many lanes at once as the user allows. Daichi starts the agents and shows what you save, as you save it, on
a map: goals → tests → the problems each found → the fixes. You do the testing.

How to play the running game (real taps, pictures, its state, Scenarios) is in the `daichi-test` skill.

## Three rules

- **One test fits one agent in one sitting.** One screen or one flow, one goal, on named screen sizes. If in
  doubt, split it: a whole game is many small tests, not a few big ones.
- **Nobody is there to answer.** Never ask the user and wait. Decide, write your guess down, go on. If
  something can't be tested, say why in the test's notes and end.
- **Play and sort agents never change the game.** They write only inside the run's folder. That is what makes
  several at a time safe. Only fix agents change the game, one per lane at a time.

## The run's folder

Everything is under `.daichi/tests/<run>/`:

```
run.md                          what the user asked (Daichi writes it); the plan agent names it first
tests/01-first-minutes.md       one per test (the plan agent writes these), played top to bottom
tests/02-shop-small-phone.md
found/02-shop-small-phone-1.md  one per problem (the play agent writes these)
found/02-shop-small-phone-1.png its picture
fixes/01-shop-prices.md         one per fix (the sort agent writes these), made top to bottom
```

## A test

```md
---
title: Shop on the smallest phone
goal: Looks
scenario: shop        # optional: the Scenario it starts at (its id, the file's name)
---
Open every part of the shop on the smallest phone. Look for text that spills out, things that overlap,
and buttons that are hard to reach.
```

`goal` groups the tests on the user's screen: Bugs, Looks, Feel, First-time player, Long play, or your own
word. When a Scenario reaches the spot, name it: the play agent jumps straight there
(`?daichi=game&scenario=<id>`) instead of playing from the start. The number of tests is the number of agent
sessions the run takes, so the user sees how big the night will be before pressing Run.

When a play agent is done, it adds a short `## Notes` at the end of its test: what it tried, what it could
not test and why.

## A problem found

```md
---
title: Coin count spills out of its box
test: 02-shop-small-phone
kind: Text spilling
where: Shop · small phone
sure: Very. Same on 3 tries.
picture: 02-shop-small-phone-1.png
status: open
---
At 1,250,000 coins the number runs past the edge of its box.

## Steps
1. Start at the Scenario "Rich player, level 12".
2. Open the Shop.
3. Look at the coins, top right.
```

One file per problem, named after its test and a number, with a picture that shows it (circle or point at the
spot when it helps). `test` is the test's file name without `.md`. Write what a person would see, not code. Keep
`sure` honest: a taste call is not a bug. Don't save a problem another test already saved; its task lists
them.

Before saving one, check the game doesn't mean it: its game plan (`docs/brief.md` and the docs it links,
`.daichi/direction/`), the user's answers (`docs/your-calls.md`) and what earlier runs sorted `meant to be`
(`.daichi/tests/*/found/`). What they show is on purpose is not a problem.

## Planning the fixes

Play agents sometimes flag what is not a problem, or what the game means to do. So before anything is fixed,
a sort agent checks each problem: it reads it, looks at the game plan (its docs in `docs/`, starting at
`docs/brief.md`; its rules in `.daichi/direction/`) and at the code, and plays its steps when unsure.
Then it adds to the problem's frontmatter:

```md
sorted: bug                     # bug | meant to be | couldn't repeat | needs you
why: The plan says prices always show; the hat has none.
fix: 01-shop-prices             # the fix it belongs to
```

- `bug`: a real problem to fix. Most are: the tests came from the game plan.
- `meant to be`: the game plan or the code shows it is on purpose. Quote where in `why`.
- `couldn't repeat`: its steps no longer show it.
- `needs you`: the last resort, only when the game plan, the user's past answers (`docs/your-calls.md`), the
  code and playing it all leave it open (a taste call nothing settles). `why` is the one plain question for
  them. Give it the `fix:` it would join if they say it is a bug. Their answer joins `docs/your-calls.md`.

A problem with `decided: you` was sorted by the user: keep it as they said. The user can sort any problem
from its ticket, so a fix agent only fixes the ones sorted `bug` when its turn comes.

Then the fix plan, one file per fix in `fixes/`, in the order they should go:

```md
---
title: The shop shows every price
follows: Shop › "Prices are always shown"     # what it follows in the game plan
careful: The coin counter reads the same list.  # what else it could change
retest: 03-shop, 07-buy-a-hat                   # tests to play again after it
lane: shop                                      # the part of the game it changes
---
Give the hat its price in the shop list, and size its picture to its box.
```

Group by part of the game: one fix per screen, system or feature, taking all the related bugs there, so the
agent fixing it sees the whole picture. Even a big round comes to about 20 to 25 fixes, a small one to fewer.
Fixes go in order, each changing the game, so order them so one doesn't undo another: the ones others
build on first.

**Lanes** let fixes go at the same time. Give each fix a `lane:`, a short name for the part of the game it
changes (`hotel`, `fight`, `map`, `sound`). Fixes in one lane go one after another, in order; fixes in different
lanes may be made at the same time, in the same game folder. So put two fixes in one lane when they change the
same files or systems (a shared kit, the fight engine, a layout both use), or when one needs the other done
first. A fix that changes the whole game (the UI kit, screen fit, server calls) takes a lane with whatever builds
on it. When unsure, share a lane: a wrong shared lane only costs time, a wrong split can break both fixes. When you plan again, fixes not started yet are yours to merge or rewrite: delete the files you
merge away and point their problems' `fix:` at the new fix. Fixes already made or being made stay as they are.

## Fixing

A fix agent gets one fix and its problems sorted `bug`. Fix each in the game, play its steps again, and play
the tests under `retest` to be sure nothing else broke. Set each problem's `status:` to `fixed` or
`still there`, with a line saying what you changed or why it is still there, and add a short `## Notes` to the
fix: what you changed, what playing again showed. Fixes of other lanes may be made at the same time: change
only what your fix needs, and leave changes you did not make as they are.
