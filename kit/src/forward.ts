/**
 * What a page tells Daichi by itself, in every engine: the problems its content has, its Scenarios
 * and live numbers, what the player did, and what the game's retention part marks.
 */
import type { IssueListener } from "@daichi/runtime/content/store";
import { recordPlayer } from "@daichi/runtime/parts/retention/playtest";
import type { Retention } from "@daichi/runtime/parts/retention/retention";
import type { Link } from "./link";
import { type Probes, WATCH_HZ, type WatchValue } from "./probes";
import { Recorder, replay, seedMath } from "./take";
import { trace } from "./trace";

/** Longest a Scenario may take in the open game before it opens in a fresh page instead. */
const SWITCH_MS = 8000;

/** Sends the page's issues to Daichi: the ones so far, then each new one and every reset. */
export function forwardIssues(
  link: Link,
  page: { onIssue(fn: IssueListener): () => void },
): () => void {
  return page.onIssue((issue) =>
    link.send(issue ? { type: "issue", ...issue } : { type: "issue-reset" }),
  );
}

/**
 * Reports the game's scenarios and watches to Daichi (doc 18) and runs a scenario when asked. Watches are
 * read 4× a second and only the ones that changed are sent.
 */
export function forwardProbes(
  link: Link,
  probes: Probes,
  /** Seeds the engine's own random too (one it has beside `Math.random`); `Math.random` always is. */
  seedEngine: (seed: number) => void = () => {},
  /** After a scenario Daichi asked for has run: this open game sends its picture (doc 29). */
  pictureScenario: (id: string) => void = () => {},
  /** How the Scenario this page opened on (`?scenario=`) went (`DaichiPage.ready`). */
  opened: Promise<boolean> = Promise.resolve(true),
): () => void {
  const offScenarios = probes.onScenarios((scenarios) =>
    link.send({ type: "scenarios", scenarios }),
  );
  const offAction = link.on("action", (m) => {
    void probes
      .runAction(m.id, m.inputs ?? {})
      .then((r) => link.send({ type: "action-done", id: m.id, ...r }));
  });
  const offTrace = trace.onTrace((t) => link.send({ type: "scenario-trace", ...t }));
  // Takes (side by side): a take starts at the page load and at every scenario Daichi jumps to.
  let unseed: (() => void) | undefined;
  const seed = (n: number) => {
    unseed?.();
    unseed = seedMath(n);
    seedEngine(n);
  };
  const recorder = new Recorder(undefined, seed);
  const offInput = typeof window === "undefined" ? () => {} : recorder.attach();
  recorder.start(null);
  let stopReplay: (() => void) | undefined;
  // The Scenario this page opened on (`?scenario=`, a fresh start): `DaichiPage` runs it itself.
  const openedOn =
    typeof location === "undefined" ? null : new URLSearchParams(location.search).get("scenario");
  let picks = 0;
  if (openedOn)
    void opened.then((ok) => {
      if (picks === 0) link.send({ type: "scenario-done", id: openedOn, ok });
    });
  // A pick jumps in this game (a quick jump); one that isn't registered, fails or hangs here
  // (where the game is now may not let it run) opens in a fresh page instead, which says how it
  // went.
  const off = link.on("scenario", (m) => {
    const pick = ++picks;
    stopReplay?.();
    recorder.start(m.id);
    const fresh = () => {
      if (pick !== picks || typeof location === "undefined") return;
      const url = new URL(location.href);
      url.searchParams.set("scenario", m.id);
      if (m.inputs) url.searchParams.set("inputs", JSON.stringify(m.inputs));
      else url.searchParams.delete("inputs");
      location.replace(url);
    };
    // A game that just connected may not have registered its scenarios yet: wait (5 s at most).
    const waitFrom = performance.now();
    const wait = async () => {
      if (pick !== picks) return;
      if (!probes.scenarioList().some((s) => s.id === m.id)) {
        if (performance.now() - waitFrom > 5000) fresh();
        else setTimeout(() => void wait(), 50);
        return;
      }
      const ran = await Promise.race([
        probes.run(m.id, m.inputs),
        new Promise<false>((r) => setTimeout(() => r(false), SWITCH_MS)),
      ]);
      if (pick !== picks) return;
      if (!ran) return fresh();
      link.send({ type: "scenario-done", id: m.id, ok: true });
      pictureScenario(m.id);
    };
    void wait();
  });
  const offTake = link.on("take", () => link.send({ type: "take", take: recorder.current() }));
  const offReplay = link.on("replay", (m) => {
    stopReplay?.();
    const { take } = m;
    const go = () => {
      seed(take.seed);
      if (take.scenario && !probes.jump(take.scenario))
        console.warn(`[daichi] no scenario "${take.scenario}"`);
      stopReplay = replay(take);
    };
    // The game registers its scenarios once its scene is up: wait for it (5 s at most).
    const waitFrom = performance.now();
    const wait = () => {
      const ready = !take.scenario || probes.scenarioList().some((w) => w.id === take.scenario);
      if (ready || performance.now() - waitFrom > 5000) go();
      else setTimeout(wait, 50);
    };
    wait();
  });
  const last = new Map<string, WatchValue>();
  const sentUnit = new Set<string>();
  const timer = setInterval(() => {
    const { values, units } = probes.readWatches();
    const changed: Record<string, WatchValue> = {};
    const newUnits: Record<string, string> = {};
    for (const [id, v] of Object.entries(values)) {
      if (last.has(id) && last.get(id) === v) continue;
      last.set(id, v);
      changed[id] = v;
      const unit = units[id];
      if (unit && !sentUnit.has(id)) {
        sentUnit.add(id);
        newUnits[id] = unit;
      }
    }
    if (Object.keys(changed).length > 0)
      link.send({
        type: "watch",
        values: changed,
        ...(Object.keys(newUnits).length > 0 ? { units: newUnits } : {}),
      });
  }, 1000 / WATCH_HZ);
  return () => {
    offScenarios();
    offAction();
    offTrace();
    off();
    offTake();
    offReplay();
    offInput();
    stopReplay?.();
    unseed?.();
    clearInterval(timer);
  };
}

/** Sends what the game's retention part marks to Daichi while its maker plays. */
export function forwardRetention(link: Link, retention: Retention): () => void {
  const offRecord = recordPlayer(retention, (play) => {
    if ("strip" in play) link.send({ type: "retention-strip", ...play });
    else link.send({ type: "retention", ...play });
  });
  const offNew = link.on("retention-new-player", () => retention.newPlayer());
  return () => {
    offRecord();
    offNew();
  };
}
