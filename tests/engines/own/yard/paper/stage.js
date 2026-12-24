/** Paper's half in the worker: the things on the stage, the time, and the drawing. */
const FRAME = 1000 / 60;

/** The line of the game that called `add`: `src/yard.js:12:9`. */
function madeAt() {
  const line = new Error().stack
    .split("\n")
    .find((l) => /:\d+:\d+/.test(l) && !l.includes("/paper/"));
  return /\/([^/]+\/[^/]+\.js:\d+:\d+)\)?$/.exec(line ?? "")?.[1];
}

export class Stage {
  things = [];
  made = 0;
  keys = new Set();
  time = 0;
  speed = 1;
  paused = false;
  /** What tools may ask, besides the stage's own; the game adds to it. */
  answers = {
    things: () => this.things,
    time: () => this.time,
    pause: (on) => {
      this.paused = on;
    },
    step: () => this.frame(FRAME),
    speed: (times) => {
      this.speed = times;
    },
    draw: () => this.draw(),
    set: (id, key, value) => {
      const thing = this.things.find((t) => t.id === id);
      if (thing) thing[key] = value;
      this.draw();
    },
    picture: async () => {
      const blob = await this.canvas.convertToBlob();
      return new FileReaderSync().readAsDataURL(blob);
    },
  };

  /** `start(stage)` puts the game on the stage; `update(seconds)` moves it. */
  constructor(start) {
    self.onmessage = async ({ data }) => {
      if (data.canvas) {
        this.canvas = data.canvas;
        this.pen = data.canvas.getContext("2d");
        this.update = start(this);
        this.run();
        postMessage({ started: true });
      } else if (data.key) {
        if (data.down) this.keys.add(data.key);
        else this.keys.delete(data.key);
      } else {
        const { id, what, args } = data;
        try {
          postMessage({ id, answer: await this.answers[what](...args) });
        } catch (error) {
          postMessage({ id, error: error.message });
        }
      }
    };
  }

  add(name, { x, y, w = 24, h = 24, color = "#ffffff" }) {
    this.made += 1;
    const thing = { id: String(this.made), name, x, y, w, h, color, at: madeAt() };
    this.things.push(thing);
    return thing;
  }

  remove(thing) {
    this.things = this.things.filter((t) => t !== thing);
  }

  /** Paper's time is its own: a worker has no frames of the page. */
  run() {
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      if (!this.paused) this.frame((now - last) * this.speed);
      last = now;
    }, FRAME);
  }

  frame(ms) {
    this.time += ms;
    this.update(ms / 1000);
    this.draw();
  }

  draw() {
    this.pen.fillStyle = "#3b6b4a";
    this.pen.fillRect(0, 0, this.canvas.width, this.canvas.height);
    for (const { x, y, w, h, color } of this.things) {
      this.pen.fillStyle = color;
      this.pen.fillRect(x - w / 2, y - h / 2, w, h);
    }
  }
}
