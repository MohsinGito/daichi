# Run a release for the user

For when the user asks you to run, drive or look after a release for them. You stand in for them: you start
its tasks, answer the agents that build them, look at what they made and accept it, so the user comes back to a
built release. Only do this when they ask; a single task they ask for is just `daichi task run <task>`.

Start by reading what they already decided: `release.md`, its plan board, the docs its features name, the
directions, `docs/your-calls.md` when there is one. Your answers come from there. If something big is open, ask
the user once, now, in one short message; then go. A release with no tasks is planned first (`plan.md`).

## The loop

`daichi release run <release>` starts it, as many tasks at once as its plan and the user's Parallel number (beside
Auto-run) allow. Then, until every task is done:

1. `daichi release wait <release>` waits until a task needs something and says what, with the command that answers
   it. Exit 3 means all still work: run it again. Don't end your turn while tasks build, or nobody is watching.
2. See to everything it lists, then wait again. If nothing is being built and tasks are left, `daichi release run`
   goes on, or says what it waits for.

| It says | You do |
|---|---|
| an agent asks, or is blocked on a decision | `daichi task answer <task> "…"`: what you decided and why, in a line or two |
| blocked on something only the user has | leave it, go on with the rest, tell them at the end |
| built, to look at | look (below), then `daichi task accept <task>`, or `daichi task answer <task> "<what to change>"` to send it back |
| pictures to approve (Pre-production) | look at each, then `daichi task approve <task> <n>` |
| stopped or failed | read why (`daichi session show <session>`), then `daichi task run <task>` |

`daichi release pause` starts nothing new. `daichi task stop <task>` stops one. `daichi task run <task>` starts any
task now, even past the Parallel number or before the ones it waits for, so use it when you know it won't
clash with what's being built.

## Answering for the user

Answer from the docs, the board and what the user told you; where they don't say, take the agent's own suggestion
or the choice that's easiest to change later. Every answer stays on its task as a comment, so the user can see
what you decided.

These stay the user's, whatever the agent suggests: money, accounts and keys, shipping and publishing, deleting
things they made, and changing what the game is (a `decided` doc).

## Looking at a built task

Look at the thing itself, not only its ticks: its Scenario or screen running in the game beside its picture on the
plan board, its checklist's evidence, and `daichi check --gate` once nothing else is being built. Send it back for what's
missing or broken against the plan, not for taste.

Pre-production pictures set the look of the whole release, and nothing that needs them starts before they're
approved. Approve them when they fit the Look direction and the board. If the user wanted to pick the looks
themselves, leave those to them and build what doesn't wait.

## At the end

Tell the user, short: what's built and where to try it, each thing you decided for them (one line each), and what
waits for them. Shipping is theirs.
