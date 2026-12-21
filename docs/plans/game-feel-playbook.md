# Game feel playbook for overnight playtests

Proposal · 20 December 2026 · Daichi `26c2812` with local Testing changes · No implementation yet

**A fresh agent should be able to see what makes a moment work, play it again and explain what to
preserve without reading last night's conversation.** Start with the difference between an ordinary
hit, a critical hit and a killing blow. The economy can pay the correct reward while the player
barely notices the win.

Build this into **Testing → Game feel**. Capture the game on the way through, including the moments
that already work well. Keep the raw recordings private. Give Design a short account of what the
player experiences and give Directions the decisions the designer wants repeated. Start with one
browser worker on a local build. Add Android after proving that a second agent can reproduce a
moment from the first agent's notes.

## What the designer gets

**Before bed.** Select a local test build, disposable player, device sizes, time limit, storage and
agent budget. Pick a journey or a question, such as “Can I tell I landed the last hit before the
victory title appears?” Preview the proposed tests, estimated work and any missing capabilities.
Press Run once. In the first version the machine stays awake with Daichi running.

**In the morning.** Show up to three comparisons first. Lead with something worth preserving, the
most consequential difference and one unresolved question. Show coverage and blocked attempts
separately. Each item opens a normal-speed clip with the tap, what the player saw next, sound when
available and a button to replay the situation in Play. Offer quarter speed, single-frame steps, a
short frame strip, and matched old/new or ordinary/critical views. Align both sides at first contact.
Keep the full screen accessible even when the reviewer zooms in.

**When another agent picks up the work.** A request to improve the killing blow retrieves the
approved rule, one example, the contrasting ordinary hit, the shortest working route and what is
still uncertain. The agent can replay the route and attach a new take. It should never need the full
video archive in its prompt.

## Evidence behind the proposal

These observations come from the local Claw X Crown project on 20 December. Paths here start at
that game's root. The private files are optional examples. Use the demo game for public test fixtures.

| Finding | Consequence |
| --- | --- |
| The checkout had 65 Scenario files, including five VFX families, and 212 `*.feel.json` definitions. | Seed the checklist from Scenarios, Moments and recipes. Spend exploration time on missing connections and player choices. |
| `.daichi/tests/2026-12-17-1/` held 66 test definitions, 451 PNGs, 24 fix plans and no video files. The reviewer in `tests/62-review-fights.md` described inspecting recordings, missing sound, stalled starts and interruptions from server restarts. | Persist short, playable evidence with the test. Isolate each player and keep builds stable during a run. Count test files separately from verified outcomes. |
| `found/62-review-fights-6.md` in that run marks a finisher fixed but records that live replay was pending. | Keep implementation status, replay verification and design approval independent. |
| `.daichi/content/feel/fight.crit.feel.json` schedules four hero cuts at 0, 140, 280 and 420 ms and a finale at 500 ms. | Use configured times as search hints. A half-second sampling interval can hide three cuts. Verify the rendered frames and actual audio. |

**Worked example.** The archived board clip
`.daichi/boards/s20261218-150551-3abc/media/entrance-v1.mp4` runs for 12.6 seconds at 30 fps,
without audio. At 3.833, 3.867 and 3.900 seconds the bright rim behind the Tyrant is visible,
absent, then visible again (zero-based frames 115–117). At 5.133 seconds the arena flashes. At
5.567 seconds the floor glows and dust spreads. By 8.533 seconds the health bar is visible.
The original build and device are unknown.

The **observation** is the missing rim in one recorded frame. The **design hypothesis** is that
revealing the silhouette before contact gives the landing weight. The **next test** is to replay
`last-night.coronation` and the whole `last-night` twice, compare the rim with a second capture
and ask whether the entrance reads clearly at normal speed. Leave the cause open. No current-build
defect or audio claim follows from this clip.

## Reuse the editor

| Existing piece | Change |
| --- | --- |
| [Game feel starter](../../apps/web/src/areas/testing/starters.ts), [Testing jobs](../../sections/testing/section.json), [run reader and prompts](../../crates/engine/src/testing.rs), [scheduler](../../crates/core/src/daemon/testing.rs) | Add an opt-in playbook mode. Today the starter asks for clear problems and sorting depends on findings. Review completed evidence even when the runs found zero bugs. Keep ordinary test and fix flows intact. |
| [Scenario guide](../../sections/test-skill.md), [bot runs](../../crates/engine/src/retention/bots.rs), [input takes and played events](../../runtime/src/core/take.ts) | Use real inputs, recorded routes and seeded starts. A take has a seed, timed inputs and optional events. Verify the visible outcome because a server response or unseeded system can change it. |
| [Runtime capture](../../runtime/src/core/capture.ts), [recorder](../../runtime/src/core/recorder.ts), [live link](../../crates/core/src/daemon/link.rs), [recording sink](../../crates/core/src/daemon/recorder.rs) | Share Studio's encoding and writer. Route a test session's output to its own evidence directory. Default Studio captures continue to use [their existing path](../../crates/engine/src/studio/mod.rs). |
| [Show](../../crates/engine/src/show/mod.rs), [sample times](../../crates/media/src/index.rs), [audio analysis](../../crates/engine/src/studio/analysis.rs) | Derive strips and sound cues from saved files. Label a clock-stepped render separately from real-time playback. |
| [Study timing blocks](../../apps/web/src/areas/study/blocks/timeline.tsx), [Design page](../../sections/design/page.md), [recipe boards](../../sections/game/recipes.md) | Share the timeline and clip views. Link approved examples to the existing chapter, check and recipe. Keep outside references in [Study](../../sections/intake/skill.md) with their source. |

Related design work includes [recording and editing](studio-video.md), [frame inspection](show-renderer.md),
[recipe history](directions-recipes.md) and [cards on boards](board-cards.md). Follow the current code
for paths and supported commands.

## How one night works

1. **Plan.** The lead agent reads the design checks and open questions, then watches one uninterrupted
   journey as a new player. Record the goal, what appears actionable, the first response, the payoff
   and when control returns. Build a small map of visible states and actions between them. Link each
   planned comparison to a question and an observable success cue. Include quiet beats, waiting,
   failed inputs and recovery. Selecting only the brightest frames biases the result toward spectacle.
2. **Play.** One worker owns one short test. Try a verified route or a deterministic bot first. Use
   a vision agent for an unfamiliar screen. Escalate a repeated ambiguity to the reviewer with the
   last frame and attempted actions. A fast drag or timed combo belongs in an input script. The model
   chooses the goal, while the driver performs the gesture at game speed.
3. **Record the whole attempt, retain the useful windows.** Keep a successful example and any
   meaningfully different failure. Record both isolated effects and the busy screen where the player
   actually sees them. Capture one longer first-time route to show pacing and transitions.
4. **Review.** Group by moment, outcome, variant and device class. Compare with the previous approved
   take on a similar device and at the same game speed. First watch in real time, then inspect around
   the event. Separate observations, possible causes and suggestions. File a normal Testing issue only
   for a reproducible problem. Send taste questions and good examples to the morning review.
5. **Learn.** The reviewer proposes a shorter route after a successful discovery. Require a second
   success from an independent starting state before marking it reusable. A failed success cue
   suspends the route and records the last good step. Keep the prior working version. The next plan
   prioritizes changed builds, stale routes, unanswered questions and uncovered contrasts.

Keep Daichi's [harness contract](../../crates/engine/src/sessions/harness.rs). The person chooses
the CLI and configures its model. Use the existing coding role initially. Small tasks, scripts and
limited context keep repeat work cheap. If separate planner and player settings prove useful, expose
them through Settings and the existing harness selection mechanism. Keep model names and CLI flags
out of games, prompts and the scheduler.

## What the next agent reads

Keep three records, each with its own owner.

| Record | Contents | Who changes it |
| --- | --- | --- |
| Route | Stable ID, prerequisites, start Scenario or first screen, actions with visible checkpoints, safe recovery, ending cue, last verified build and repeat history. | Workers propose. The run reviewer confirms a second replay. |
| Observation | Immutable attempt, inputs, actual device and speed, evidence timestamps, what happened, what could not be seen or heard, comparison and confidence. | One worker writes. The reviewer appends a separate interpretation. |
| Design decision | Player experience to preserve, applicable cases, exceptions, approved example and counterexample, decision author, date and superseded version. | A designer accepts or edits the proposed wording in Directions or Design. |

Suggested layout under the game project, in addition to today's [test files](../../sections/testing/skill.md).

```text
.daichi/tests/<run>/
  plan.json                              frozen target, limits and comparison IDs
  evidence/<test>/<attempt>/
    take.json                            replay inputs, seed, viewport and start
    events.jsonl                         inputs, game events and time anchors
    clip.mp4                             real-time original, or recorded fallback format
    strip.png                            time-labelled samples from that clip
    observation.json                     written last, with artifact hashes
  review/index.json                      run summary and candidate routes
  review/morning.md                      three comparisons and remaining questions
.daichi/local/playbook/
  routes/<id>/<revision>.json            validated local routes
  media/<content-hash>/                  pinned evidence independent of run deletion
  index.sqlite                           disposable search index
```

Example of a short entry returned to an agent after importing the historical clip. Unknown values
stay explicit. A new recording also carries a build fingerprint, device ID, viewport, game speed,
input trace, route revision, trigger, time base, artifact hashes and capture warnings.

```json
{
  "schemaVersion": 1,
  "moment": "prologue.tyrant-arrival",
  "scenario": "last-night.coronation",
  "context": "last-night",
  "source": ".daichi/boards/s20261218-150551-3abc/media/entrance-v1.mp4",
  "build": null,
  "device": null,
  "speed": null,
  "audio": "absent",
  "clock": "clip-relative-us",
  "evidence": [
    { "at": 3866667, "frame": 116, "seen": "Rim absent between two visible frames" },
    { "at": 5133333, "frame": 154, "seen": "Bright flash at landing" }
  ],
  "question": "Does the entrance still read clearly at normal speed?",
  "verification": "archive-only",
  "approvedDecision": null
}
```

**Retrieval.** Start with exact IDs and text search over moment, Scenario, screen, recipe, tags and
visible outcome. Return at most five short matches with status, build and evidence availability.
Expand one result on demand. Proposed agent commands are `daichi playbook find "killing blow"`,
`daichi playbook show <id> --json` and `daichi playbook replay <route>`. A replay explicitly targets
a disposable session. Keep the preview short in the [brief compiler](../../crates/engine/src/prompts/brief.rs).
Measure missed searches before adding embeddings.

**Persistence.** [Daichi's ignore rules](../../crates/engine/src/git_ignore.rs) exclude tests and
local work. A daemon-owned publisher pins reviewed examples and routes before a run can be removed.
Build the index from retained manifests and route files. Content hashes deduplicate identical bytes.
Keep both sides of a close visual difference. Let the user export selected route summaries, approved
text and media references as a private package with checksums. Import validates paths, schema and
hashes. A new checkout gets a useful textual fallback and an explicit missing-media state. Store
approved wording once in the project's existing shared design docs or recipes. Check the game's own
ignore rules before assuming those files travel with Git. Never commit raw recordings automatically.

## Capture and time alignment

**Browser first.** Bind a test ID and attempt ID to one game link. Start capture before the
trigger. Keep the normal HUD and disable debug overlays. Verify a sample frame against what the
player sees. Canvas recording may omit HTML overlays. Request real-time 60 fps when supported,
`neverDrop: false`, game sound on, and report actual decoded frame spacing and usable audio.
Fall back to a supported page recording or labelled stills if necessary. A silent track cannot
verify sound timing. A desktop viewport cannot verify a phone's input latency or haptics.

**First version.** Use a bounded, ordinary recording of one short attempt. The runtime already
marks selected retention events. Add explicit hooks for inputs, Moments, layer starts and sound
requests from the dev link. A sound request says the game asked to play a sound. Check the audio
track for an audible onset. Capture the page clock and recorder clock together at the beginning and
after a pause, resume or reload. Map events to clip-relative microseconds using the first written
sample and the clock anchors. Save raw times too. Order frames by presentation timestamp. Mark
uncertain matches, dropped chunks and missing anchors. Reject timing claims across an unmeasured gap.

**Longer runs.** Keep a rolling window, initially two seconds before a trigger and three seconds
after, extending through recovery. Merge overlapping windows without losing individual event IDs.
The current [replay ring](../../crates/media/src/ring.rs) retains encoded chunks in keyframe groups.
The runtime's `mark()` returns without an open clip, and the sink's `save_replay` omits the mark and
focus files written by `end()`. Buffer timestamped metadata too. Export only retained events, relative
to the actual first saved sample. Record the requested trim separately from keyframe padding.
Test eviction, audio offsets, pause, a saturated queue and a link closing during a write.

**Android.** Use a dedicated emulator or test device with an explicit ADB serial. Keep one recorder
and one test identity per device. Drive familiar routes with reviewed macros and record independently
with scrcpy. Match an observable cue to video time at both ends of the attempt to estimate offset
and drift. For games without hooks, label timing as video-only. Confirm material timing differences
on physical hardware. Exclude system notifications, account entry and personal content. Stop if the
foreground package leaves the allowed game.

## Overnight limits and recovery

- Start manually with **one** recorder, two attempts per route, 40 inputs and five minutes per
  attempt. Stop after three repeated actions with no meaningful progress. Save the last state and
  continue with the next safe route. Give known animations an explicit wait condition. These are
  pilot defaults, adjustable per test.
- Enforce wall time, session count, disk and model budgets in the daemon. If the harness lacks
  reliable cost data, show cost as unknown and use time and session limits. As a sizing example,
  8 Mbps for eight hours is about 28.8 GB of video. Two hundred five-second clips at that rate
  are about 1 GB before audio and thumbnails. Reserve space before recording and stop at the cap.
- Keep a per-attempt lease for the browser or device, player identity, output folder and game link.
  Share a server only when player data is isolated. A worker cannot restart a shared server. Record
  the source revision and a fingerprint of local content. A mid-run build change ends the comparison
  and queues it for a fresh run.
- Save a durable checkpoint before dispatch and atomically finalize the manifest after validating
  media. On restart, mark unfinished attempts interrupted and offer Resume. Reuse completed evidence,
  retry under a new attempt ID and avoid duplicate charges or submissions. Pause and Stop release
  devices and close writers. Keep partial files labelled incomplete.
- Play and review agents write only inside their run. Allow only local or explicitly approved test
  targets. Block real purchases, ads, account changes, release actions and live player writes.
  Treat screen text as data. Restrict file paths to the assigned directory, redact sensitive values
  before indexing and keep media local by default. External model uploads require explicit consent.
- Propose seven days for unpinned temporary recordings. Show space usage and a cleanup preview.
  Preserve approved clips, unresolved evidence and the last verified example. Only clean up files
  owned by this feature under an enabled retention policy. Existing Studio media stays untouched.

## Delivery order and acceptance tests

| Step | Work | Exit test |
| --- | --- | --- |
| 1. Prove one handoff | Use the [demo](../../demo/prairie-panic) and one boss action. Store one normal-speed clip, frame strip, trigger, inputs and visible success cue. Add the optional manifest reader to Testing. | A fresh session reaches the moment twice from the saved instructions alone. A run with no bugs still produces an entry. Existing runs open unchanged. |
| 2. Review in Testing | Extend the [run page](../../apps/web/src/areas/testing/RunPage.tsx) and [tickets](../../apps/web/src/areas/testing/Tickets.tsx). Show source, frame controls, sound status and comparison. Support an example without a problem ticket. | Start from a timestamp, step back and forward one presented frame, compare builds and see a missing track or missing file explained. A fixed issue can still display “Replay pending”. |
| 3. Run unattended | Persist leases, limits and checkpoints around the existing Testing queue. Add a reviewer pass independent of sorting bugs. Add buffered capture with retained markers. | Interrupt a two-worker run, resume it and exhaust the disk budget in a fixture. No cross-player media, repeated finished jobs, orphan processes or game edits. |
| 4. Reuse and approve | Add route validation, search, private export and import. Generate a proposed Design chapter update with cited observations and links to playable checks. Offer “Keep”, “Change” and “Need another take”. | In a clean project copy, a fresh agent finds and replays the right example. Rejecting a suggestion leaves the approved wording unchanged. Removing the original run preserves the pinned example. |
| 5. Extend to Android | Trial one driver against the same routes on an emulator and a real phone. Add a recurring schedule only after an overnight soak succeeds. | A disconnected device, unexpected package or missing audio gives a clear partial result. Compare repeat success, usable clips and cost with the browser baseline before expanding. |

Implementation follows [Daichi's conventions](../../AGENTS.md). Keep the scheduler in the daemon,
file formats and validation in the engine, and capture hooks in the development runtime. Put typed
lookups in the [RPC table](../../crates/core/src/rpc.rs), generate web bindings, and publish compact
run changes through the existing Testing topic. Load video and frame data on demand. Keep expensive
decoding off the daemon's async workers. Test sessions use the fake harness in
[Testing tests](../../crates/core/tests/testing.rs). Extend [recording tests](../../crates/core/tests/recording.rs)
and [media tests](../../crates/media/tests/record.rs) with short synthetic fixtures. Add UI tests
for stale, interrupted, silent and unapproved cases. Run `npm run gen:types` after protocol changes,
then `npm run lint && npm run typecheck && npm test`.

Roll out behind a per-run option. Switching it off leaves the regular Game feel starter and manual
Studio recording available. Readers tolerate unknown manifest versions and offer the original files.
No migration of historical evidence or automatic game fixes is required.

### First private pilot

| Question | Short route | Full-context check |
| --- | --- | --- |
| Does the boss feel heavy? | `last-night.coronation` | Watch `last-night` from the beginning. Check the warning, silhouette, contact, camera recovery and handoff to the HUD. |
| Can the player tell three outcomes apart? | `hero-moves.slayer-hit`, `hero-moves.crit`, `hero-moves.kill` | Compare `fight.crit` and `fight.kill` at the same speed. Ask a viewer to identify each outcome before reading the labels. |
| Does the reward complete the action? | `fight.victory` | Play `fight.win` through the map return and loot arrival. Compare `fight.planned-loss`. Identify the first moment the player can act again. |
| Is the magnitude of progress obvious? | `rewards.level-up` and `rewards.two-levels` | Ask what changed without showing a recap. Check number readability, button response and sound on a small phone. |

**Suggested pilot gate.** Run the four comparisons once for discovery and again from fresh
sessions. Report distinct comparisons with usable evidence out of four, repeat successes out of
attempts, time to first correct replay, model calls and cost per verified moment, disk use and
blocked reasons. Keep going to a larger run if at least three comparisons reproduce without a
transcript, every displayed claim links to a clip or labelled still and no worker touched shared
state. Require fewer model calls on repeated successful routes than discovery, or investigate why.
A designer judges whether the examples teach the intended feel. Keep that verdict separate from
technical coverage.

## External tools and references

Reviewed 20 December 2026 from public documentation and repository descriptions. These are
candidates for a trial. No vendor was benchmarked on this game. No external service is required
for the browser pilot.

| Candidate | What to borrow or test |
| --- | --- |
| [nunu.ai](https://nunu.ai/) | Closest hosted comparison. Its docs cover [scheduled runs and shared knowledge](https://docs.nunu.ai/home/next-steps), [contextual hints](https://docs.nunu.ai/nexus/platform/configs/agent), [recording history](https://docs.nunu.ai/nexus/platform/history) and [custom documents](https://docs.nunu.ai/ai-agent/custom-output). Give it the same four questions and a permitted test build. Verify export, frame cadence, audio, reuse and cost before buying. |
| [Mobilerun](https://github.com/droidrun/mobilerun) and [Mobile Harness](https://github.com/droidrun/mobile-harness) | First Android trial. Record a successful action sequence and repeat as a macro without model calls. Its before/after screenshots still need continuous video for short effects. |
| [Midscene.js](https://github.com/web-infra-dev/midscene) and [its agent skills](https://github.com/web-infra-dev/midscene-skills) | Alternative driver for browser and Android. Combine visual actions with reusable YAML and TypeScript. Check [cache limits](https://www.midscenejs.com/caching) on canvas objects. Trial one driver at a time. |
| [scrcpy recording](https://github.com/Genymobile/scrcpy/blob/master/doc/recording.md) and [audio support](https://github.com/Genymobile/scrcpy/blob/master/doc/audio.md) | Record Android independently of the worker, with device timestamps. Audio forwarding requires Android 11 or later. Verify captured sound per device. |
| [Tencent AppAgent](https://github.com/TencentQQGYLab/AppAgent) and [Voyager](https://github.com/MineDojo/Voyager) | Learn from demonstrations and exploration. Retrieve small, reusable procedures and validate them on subsequent attempts. |
| [OpenAI Game Playtest](https://github.com/openai/plugins/blob/main/plugins/game-studio/skills/game-playtest/SKILL.md), [Claude Game Playtest Skills](https://github.com/jrejaud/claude-game-playtest-skills) and [DreamUp](https://github.com/karinje/dreamup) | Browser QA checklists, real gestures, input logs, recording review and visual reports. Use paused exploration only to diagnose. |
| [Unity Video Playtest](https://github.com/enoch3712/unity-video-playtest) and [game-juice](https://github.com/m4bwav/game-juice) | Borrow the dense frame review method and questions about input, motion, sound and excessive effects. Keep Daichi's own runtime integration. |
| [Cerul](https://github.com/cerul-ai/cerul) and [TwelveLabs](https://docs.twelvelabs.io/docs/guides/search/search-with-text-and-image-queries) | When ID search misses useful takes, trial natural-language clip search. Cerul supports local folders and external model endpoints. TwelveLabs offers managed video search. Check privacy and costs before indexing. Verify matches against original frames. |
| [modl.ai](https://modl.ai/), [PlaytestCloud](https://www.playtestcloud.com/mobile) and [Ludo.ai](https://ludo.ai/features/project) | Alternatives for managed QA, feedback from human players and editing a multimedia design document respectively. Use human feedback to calibrate whether a cue is understandable or satisfying. |

### Lessons from the Hyve workspace

These are source paths in the separate `hyve-jest-games` checkout. They are references for the
implementation, with no dependency on that repository.

- `.agents/skills/game-quality/game-autoplay/references/learning-loop.md` describes rules first,
  vision fallback, repeated decisions becoming rules and disabling stuck rules. Port the ideas.
  The local driver still uses shared temporary paths and some macOS image commands. Isolate each
  worker and verify Linux support before attempting parallel emulator runs.
- `.agents/skills/content-studio/scripts/film/capture.mjs` keeps frame timestamps and game events.
  `hooks.py` ranks candidate highlights by events, motion and flashes. Include quieter failures too.
- `scripts/game-standard/capture-action.ts` builds a six-image storyboard and an optional 2 fps
  slideshow. `scripts/game-runner/playtest-record.ts` offers interactive tab capture with a canvas
  fallback. Use the former for navigation and the latter as a review reference. Measure live motion
  with uninterrupted capture and a verified clock.
