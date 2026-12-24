// Runs in a game's page before anything else, so two runs give the same: time moves by one even
// frame at a time, timers come on those frames, and random numbers repeat. Only pages Daichi opens
// (`daichiLink=`) get it.
//
// Where a game is depends on when somebody looks, so the test looks at a moment it knows: some
// frames after a Scenario is there and pictured, or after Daichi's own stage has all its files, the
// game stops, held by the kit's clock as Daichi's Pause holds it. From there it goes on by the
// frames the test asks for, or freely after `go()`.
(() => {
  if (!new URLSearchParams(location.search).has("daichiLink")) return;
  const FRAME = 1000 / 60;
  const START = Date.UTC(2026, 0, 1);
  const STOPS_AFTER = 60;
  /** Frames of the browser without a new file: everything has loaded. */
  const QUIET = 30;
  const raf = window.requestAnimationFrame.bind(window);
  let now = 0;

  const timers = new Map();
  let ids = 1;
  const add =
    (every) =>
    (run, ms = 0, ...args) => {
      timers.set(ids, { run: () => run(...args), due: now + ms, ...(every && { every: ms }) });
      return ids++;
    };
  const clear = (id) => void timers.delete(id);
  Object.assign(window, {
    setTimeout: add(false),
    setInterval: add(true),
    clearTimeout: clear,
    clearInterval: clear,
  });
  const runTimers = () => {
    const due = [...timers].filter(([, t]) => t.due <= now).sort(([, a], [, b]) => a.due - b.due);
    // Each on its own, so one that throws doesn't keep the others.
    for (const [id, timer] of due)
      queueMicrotask(() => {
        if (!timers.has(id)) return;
        if (timer.every === undefined) timers.delete(id);
        else timer.due = now + timer.every;
        timer.run();
      });
  };

  /** The frame to stop at; the test holds the game. */
  let stopAt;
  let stopped = false;
  let built = false;
  const waiting = [];
  const game = () => window.__daichiHead.clock;
  const stop = () => {
    stopAt = undefined;
    stopped = true;
    // Holding the page wouldn't hold a game with a time of its own, and Daichi doesn't let it go.
    if (!window.__ownTime) game().hold(true);
    for (const done of waiting.splice(0)) done();
  };
  let quiet = 0;
  new PerformanceObserver(() => {
    quiet = 0;
  }).observe({ type: "resource" });
  /** A character on a stage comes as a file of its own, and moves from then on: its time waits. */
  const stage = async () => {
    built = true;
    game().hold(true);
    for (quiet = 0; quiet < QUIET; quiet++) await new Promise(raf);
    for (let i = 0; i < STOPS_AFTER; i++) await game().step(FRAME);
    stop();
  };
  const tick = () => {
    raf(tick);
    now += FRAME;
    runTimers();
    if (!built && window.__daichiStage === "built") void stage();
    if (stopAt !== undefined && now >= stopAt) stop();
  };
  raf(tick);
  const { send } = WebSocket.prototype;
  WebSocket.prototype.send = function (data) {
    if (typeof data === "string" && data.startsWith('{"type":"scenario-')) {
      const { type, ok } = JSON.parse(data);
      if (type === "scenario-done") stopped = false;
      if (type === "scenario-shot" || ok === false) stopAt = now + STOPS_AFTER * FRAME;
    }
    return send.call(this, data);
  };

  window.requestAnimationFrame = (run) => raf(() => run(now));
  performance.now = () => now;
  window.Date = class extends Date {
    constructor(...args) {
      if (args.length) super(...args);
      else super(START + now);
    }
    static now() {
      return Math.round(START + now);
    }
  };
  let seed = 1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  window.__clock = {
    /** The page's time, which also passes while the game is paused. */
    now: () => now,
    /** Settles once the test holds the game. */
    stops: () => (stopped ? undefined : new Promise((done) => waiting.push(done))),
    /** The game goes on by itself; `paused`: Daichi's Pause holds it from here on. */
    go: (paused = false) => {
      if (stopped && !paused) game().hold(false);
      stopped = false;
    },
    /** This many frames: of the game while the test holds it, else of the page. */
    frames: async (n) => {
      for (let i = 0; i < n; i++) {
        if (stopped && game().held) await game().step(FRAME);
        else await new Promise(raf);
      }
    },
  };
})();
