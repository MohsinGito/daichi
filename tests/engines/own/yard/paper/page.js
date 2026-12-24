/**
 * Paper, a small 2D engine: the game and its picture are in a worker, this is its half in the page.
 * It makes the canvas, passes the keys on, and lets tools ask the worker things.
 */
export class Paper {
  constructor(game, { width, height }) {
    this.width = width;
    this.height = height;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    document.body.append(this.canvas);
    this.waiting = new Map();
    this.asked = 0;
    this.worker = new Worker(game, { type: "module" });
    this.worker.onmessage = ({ data }) => this.hear(data);
    this.worker.onerror = (e) => dispatchEvent(new CustomEvent("paper:error", { detail: e }));
    const canvas = this.canvas.transferControlToOffscreen();
    this.worker.postMessage({ canvas }, [canvas]);
    for (const type of ["keydown", "keyup"])
      addEventListener(type, (e) =>
        this.worker.postMessage({ key: e.code, down: type === "keydown" }),
      );
  }

  hear({ started, id, answer, error }) {
    if (started) {
      globalThis.paper = this;
      dispatchEvent(new CustomEvent("paper:start", { detail: this }));
    }
    const asked = this.waiting.get(id);
    this.waiting.delete(id);
    if (error !== undefined) asked?.fail(new Error(error));
    else asked?.done(answer);
  }

  /** Asks the stage in the worker: `things`, `set`, or what the game answers itself. */
  ask(what, ...args) {
    const id = ++this.asked;
    this.worker.postMessage({ id, what, args });
    return new Promise((done, fail) => this.waiting.set(id, { done, fail }));
  }

  end() {
    this.worker.terminate();
    this.canvas.remove();
  }
}
