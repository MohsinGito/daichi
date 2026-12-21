// The Direct player of Study's Play (plan `study-play`): Midscene, with a model that reads
// pictures, plays a game on an Android phone one short piece at a time. Daichi's daemon writes
// this file next to Midscene (`~/.daichi/tools/midscene`), runs it with node there, films the
// phone, and reads what happens as JSON lines on stdout:
//   {"piece": n}               a piece starts (the daemon starts a new clip)
//   {"said": "…", "seconds": s} what it did (also its line in notes.md)
//   {"help": "why"}            it is stuck: it waits for a line on stdin, then carries on
//   {"done": true}             its playing time is up
// Before every piece it reads playbook.md and lessons.md (the agent writes them) and the last
// lines of notes.md (its own diary), and is asked to try something it hasn't yet. After each tap
// the new screen is compared with the screens before its last 8 taps: one it saw already is
// "nothing new", and it is told; 6 in a row, its own CallForHelp, or two pieces ending where they
// started stop it for the agent. The model comes from MIDSCENE_MODEL_* in its environment.
// Usage: node player.mjs --dir=<game>/play --serial=<adb serial> --minutes=60 --first=1
//        --tmp=<dir> --ffmpeg=<path> [--pieceSeconds=150]
import { execFile, execFileSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { AndroidAgent, AndroidDevice } from "@midscene/android";
import { z } from "@midscene/core";

const arg = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.join("=")];
  }),
);
const DIR = arg.dir;
const SERIAL = arg.serial;
const MINUTES = Number(arg.minutes ?? 60);
const PIECE_SECONDS = Number(arg.pieceSeconds ?? 150);
const TMP = arg.tmp;
const FFMPEG = arg.ffmpeg || "ffmpeg";
const ADB = process.env.MIDSCENE_ADB_PATH || "adb";
/** Screens back a new one is compared with, how alike counts as the same, and how many taps in
 * a row with nothing new stop the piece. */
const SEEN = 8;
const SAME = 0.9;
const STALE = 6;

mkdirSync(TMP, { recursive: true });
const say = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const read = (name) => {
  try {
    return readFileSync(join(DIR, name), "utf8").trim();
  } catch {
    return "";
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (path) =>
  writeFileSync(
    path,
    execFileSync(ADB, ["-s", SERIAL, "exec-out", "screencap", "-p"], { maxBuffer: 64 << 20 }),
  );
const oneLine = (s) => String(s).replace(/\s+/g, " ").trim().slice(0, 240);

/** How alike two screenshots are: 1 is the same picture. */
async function alike(a, b) {
  try {
    const { stderr } = await promisify(execFile)(FFMPEG, [
      "-v",
      "info",
      "-i",
      a,
      "-i",
      b,
      "-lavfi",
      "[0]scale=270:-1,format=gray[x];[1]scale=270:-1,format=gray[y];[x][y]ssim",
      "-f",
      "null",
      "-",
    ]);
    return Number(/All:([0-9.]+)/.exec(stderr)?.[1] ?? 0);
  } catch {
    return 0;
  }
}

/** The phone, minus the raw shell and the back and home keys (back once closed the game), with
 * "nothing new" after each tap and a way to call the agent. */
class GameDevice extends AndroidDevice {
  stop = null;
  taps = 0;
  stale = 0;
  actionSpace() {
    const actions = super
      .actionSpace()
      .filter((a) => !["RunAdbShell", "AndroidBackButton", "AndroidHomeButton"].includes(a.name));
    return [
      ...actions.map((a) =>
        a.name !== "Tap"
          ? a
          : {
              ...a,
              call: async (param, ctx) => {
                shot(join(TMP, `seen-${this.taps++ % SEEN}.png`));
                const out = await a.call.call(this, param, ctx);
                await sleep(1000);
                const after = join(TMP, "after.png");
                shot(after);
                const seen = Array.from({ length: Math.min(this.taps, SEEN) }, (_, k) =>
                  join(TMP, `seen-${k}.png`),
                );
                const scores = await Promise.all(seen.map((p) => alike(p, after)));
                if (Math.max(...scores) < SAME) this.stale = 0;
                else {
                  this.stale += 1;
                  if (ctx?.task)
                    ctx.task.planningFeedback = `Nothing new: this screen looks like one you already saw in your last few taps (${this.stale} taps in a row with nothing new).`;
                  if (this.stale >= STALE)
                    this.stop?.(`${this.stale} taps in a row brought nothing new`);
                }
                return out;
              },
            },
      ),
      {
        name: "CallForHelp",
        description:
          "Call an expert when you are lost: you do not know what the game wants, or what you try does not work. The expert gets you unstuck and tells you what went wrong.",
        paramSchema: z.object({
          problem: z.string().describe("What you were trying to do and what went wrong"),
        }),
        sample: { problem: "I want to close this window, but tapping the X does nothing" },
        call: async (param) => this.stop?.(`the player asked: ${param.problem}`),
      },
    ];
  }
}

const goal = (
  notes,
) => `Play this game like a curious new player who wants to see everything it has.

What you did in your last pieces (newest last; one line each):
${notes || "(nothing yet: this is your first)"}

Now look at the screen. If a popup, reward, tutorial or card is open, finish it first. Otherwise pick ONE thing you
have not tried above (a building, a button, a tab, a monster, a node, a reward, a new area) and try it.
Watch what happens. Stop after that one thing, and say in one short sentence what you did and what you saw.
If you are lost, use CallForHelp.`;

/** One piece: a fresh Midscene agent with the playbook and the lessons. */
async function piece() {
  const lessons = read("lessons.md");
  const context =
    read("playbook.md") + (lessons ? `\n\n## Lessons from your mistakes\n${lessons}\n` : "");
  const notes = read("notes.md").split("\n").filter(Boolean).slice(-12).join("\n");
  const t0 = Date.now();
  const steps = [];
  const device = new GameDevice(SERIAL);
  await device.connect();
  const agent = new AndroidAgent(device, {
    aiContexts: { act: context, default: context },
    replanningCycleLimit: 20,
    generateReport: false,
    onTaskStartTip: (tip) => {
      if (!tip.startsWith("Plan")) steps.push(`${Math.round((Date.now() - t0) / 1000)}s ${tip}`);
    },
  });
  const start = join(TMP, "start.png");
  const end = join(TMP, "end.png");
  shot(start);
  const abort = new AbortController();
  let help = "";
  device.stop = (why) => {
    help = why;
    abort.abort();
  };
  const timer = setTimeout(() => abort.abort(), PIECE_SECONDS * 1000);
  let said = "";
  try {
    said = String(await agent.aiAct(goal(notes), { abortSignal: abort.signal }));
  } catch (e) {
    // Out of time is normal: remember what it tapped instead of its last words.
    const taps = [
      ...new Set(steps.filter((s) => / Tap - /.test(s)).map((s) => s.split(" Tap - ")[1])),
    ].slice(-5);
    said = help
      ? `(needs help: ${help}) tapped: ${taps.join("; ")}`
      : abort.signal.aborted
        ? `(out of time) tapped: ${taps.join("; ")}`
        : String(e?.message ?? e).slice(0, 300);
  }
  clearTimeout(timer);
  await sleep(1000);
  shot(end);
  const status = help ? "help" : (await alike(start, end)) >= SAME ? "stuck" : "played";
  return { status, help, said, steps, seconds: Math.round((Date.now() - t0) / 1000) };
}

// Lines from the daemon: each one lets a stuck player carry on.
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
let n = Number(arg.first ?? 1);
let played = 0;
let stuckInRow = 0;
while (played < MINUTES * 60) {
  const id = String(n).padStart(2, "0");
  say({ piece: n });
  const r = await piece();
  played += r.seconds;
  appendFileSync(
    join(DIR, "notes.md"),
    `- piece ${id}${r.status === "stuck" ? " (stuck)" : ""}: ${oneLine(r.said)}\n`,
  );
  say({ said: oneLine(r.said), seconds: r.seconds });
  stuckInRow = r.status === "stuck" ? stuckInRow + 1 : 0;
  // Stuck with time left: the agent gets it going (when its time is up, the play just ends).
  if ((r.status === "help" || stuckInRow >= 2) && played < MINUTES * 60) {
    copyFileSync(join(TMP, "end.png"), join(DIR, "stuck.png"));
    writeFileSync(join(DIR, "stuck.txt"), `${r.steps.join("\n")}\n`);
    say({
      help:
        r.status === "help" ? r.help : "two pieces in a row ended on the screen they started on",
    });
    const go = await lines.next();
    if (go.done) process.exit(0);
    stuckInRow = 0;
  }
  n += 1;
}
say({ done: true });
process.exit(0);
