// Runs in a game's page before anything else, so two runs draw the same: time moves by one even
// frame at a time and random numbers repeat. Only pages Daichi opens (`daichiLink=`) get it. It keeps
// going while the game is paused; `__clock` is how the test reads it and waits by frames.
(() => {
  if (!new URLSearchParams(location.search).has("daichiLink")) return;
  const FRAME = 1000 / 60;
  const START = Date.UTC(2026, 0, 1);
  const raf = window.requestAnimationFrame.bind(window);
  let now = 0;
  const tick = () => {
    now += FRAME;
    raf(tick);
  };
  raf(tick);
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
  window.__clock = {
    now: () => now,
    frames: (n) =>
      new Promise((done) => {
        const wait = () => (n-- > 0 ? raf(wait) : done());
        wait();
      }),
  };
  let seed = 1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
