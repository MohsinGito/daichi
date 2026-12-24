/** A hidden Chrome, driven over its DevTools socket. */
import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sleep } from "./wait.ts";

const CLOCK = readFileSync(new URL("./clock.js", import.meta.url), "utf8");

const FLAGS = [
  "--headless=new",
  ...(process.platform === "linux" ? ["--use-angle=vulkan", "--ignore-gpu-blocklist"] : []),
  "--no-first-run",
  "--no-default-browser-check",
  "--mute-audio",
  "--autoplay-policy=no-user-gesture-required",
  "--disable-background-networking",
  // The game's frame inside the app stays in the same process, so `clock.js` reaches it too.
  "--disable-site-isolation-trials",
  "--disable-features=BackForwardCache,IsolateOrigins,site-per-process",
  "--hide-scrollbars",
  "--remote-debugging-port=0",
];

interface Event {
  method: string;
  // biome-ignore lint/suspicious/noExplicitAny: DevTools events have a shape each
  params: any;
  sessionId?: string;
}

export interface Size {
  width: number;
  height: number;
  scale: number;
}

export class Chrome {
  private calls = 0;
  private readonly waiting = new Map<
    number,
    { done: (v: never) => void; fail: (e: Error) => void }
  >();
  readonly listeners: ((e: Event) => void)[] = [];
  private readonly child: ChildProcess;
  private readonly ws: WebSocket;
  private readonly dir: string;

  private constructor(child: ChildProcess, ws: WebSocket, dir: string) {
    this.child = child;
    this.ws = ws;
    this.dir = dir;
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (!m.id) {
        for (const hear of this.listeners) hear(m);
        return;
      }
      const call = this.waiting.get(m.id);
      this.waiting.delete(m.id);
      if (m.error) call?.fail(new Error(m.error.message));
      else call?.done(m.result as never);
    };
  }

  static async start(): Promise<Chrome> {
    const exe = process.env.CHROME ?? "google-chrome";
    // Chrome keeps a socket here, whose path may not be long.
    const dir = mkdtempSync(join(tmpdir(), "daichi-"));
    const child = spawn(exe, [...FLAGS, `--user-data-dir=${dir}/profile`, "about:blank"], {
      stdio: ["ignore", "ignore", "pipe"],
      env: { ...process.env, TMPDIR: dir },
    });
    // However the test ends, also when it crashes.
    process.once("exit", () => {
      // Its helpers still write for a moment; nothing but this can wait here.
      if (child.kill("SIGKILL")) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    });
    const url = await new Promise<string>((done, fail) => {
      let said = "";
      child.once("error", () => fail(new Error(`no Chrome at "${exe}" (set CHROME to its path)`)));
      child.once("exit", () => fail(new Error(`Chrome ended: ${said}`)));
      child.stderr?.on("data", (bytes) => {
        said += bytes;
        const at = /DevTools listening on (ws:\S+)/.exec(said)?.[1];
        if (at) done(at);
      });
    });
    const ws = new WebSocket(url);
    await new Promise((done) => {
      ws.onopen = done;
    });
    return new Chrome(child, ws, dir);
  }

  // biome-ignore lint/suspicious/noExplicitAny: DevTools answers have a shape each
  send(method: string, params: object = {}, sessionId?: string): Promise<any> {
    const id = ++this.calls;
    this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((done, fail) => this.waiting.set(id, { done, fail }));
  }

  /** `ownTime`: the game in it doesn't stop with the page's clock. */
  async page(size: Size, ownTime = false): Promise<Page> {
    const { targetId } = await this.send("Target.createTarget", {
      url: "about:blank",
      newWindow: true,
    });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const page = new Page(this, targetId, sessionId);
    await page.send("Page.enable");
    await page.send("Runtime.enable");
    await page.send("Log.enable");
    await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `window.__ownTime = ${ownTime};\n${CLOCK}`,
    });
    await page.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await page.send("Emulation.setDeviceMetricsOverride", {
      width: size.width,
      height: size.height,
      deviceScaleFactor: size.scale,
      mobile: false,
    });
    return page;
  }

  async stop(): Promise<void> {
    const ended = new Promise((done) => this.child.once("exit", done));
    void this.send("Browser.close");
    await ended;
    rmSync(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

export class Page {
  /** Errors the page said, oldest first. */
  readonly errors: string[] = [];
  /** Where JS runs in the pages inside this one, oldest first. */
  private readonly inside: number[] = [];
  private readonly chrome: Chrome;
  private readonly targetId: string;
  private readonly sessionId: string;

  constructor(chrome: Chrome, targetId: string, sessionId: string) {
    this.chrome = chrome;
    this.targetId = targetId;
    this.sessionId = sessionId;
    chrome.listeners.push((e) => {
      if (e.sessionId !== sessionId) return;
      if (e.method === "Runtime.executionContextCreated") {
        const { id, auxData } = e.params.context;
        if (auxData.isDefault && auxData.frameId !== targetId) this.inside.push(id);
      } else if (e.method === "Runtime.executionContextDestroyed") {
        const i = this.inside.indexOf(e.params.executionContextId);
        if (i >= 0) this.inside.splice(i, 1);
      } else if (e.method === "Runtime.executionContextsCleared") {
        this.inside.length = 0;
      } else if (e.method === "Runtime.exceptionThrown") {
        const { exception, text } = e.params.exceptionDetails;
        this.errors.push(exception?.description ?? text);
      } else if (e.method === "Runtime.consoleAPICalled" && e.params.type === "error") {
        const args = e.params.args as { value?: unknown; description?: string }[];
        this.errors.push(args.map((a) => a.value ?? a.description ?? "").join(" "));
      }
    });
  }

  /** Asks Chrome. It may never answer when the page goes away meanwhile, so there is a limit. */
  // biome-ignore lint/suspicious/noExplicitAny: DevTools answers have a shape each
  async send(method: string, params: object = {}, ms = 20_000): Promise<any> {
    const r = await Promise.race([this.chrome.send(method, params, this.sessionId), sleep(ms)]);
    if (!r) throw new Error(`Chrome didn't answer: ${method} ${JSON.stringify(params)}`);
    return r;
  }

  /** Opens an address. Asked again when a page the game loads by itself came in between. */
  async goto(url: string): Promise<void> {
    for (let i = 0; i < 5; i++) {
      this.errors.length = 0;
      if (await this.send("Page.navigate", { url }, 5000).catch(() => false)) return;
    }
    throw new Error(`Chrome didn't open ${url}`);
  }

  /** Closes what the page shows. A moment later: Chrome drops an address that follows at once. */
  async leave(): Promise<void> {
    await this.goto("about:blank");
    await sleep(150);
  }

  /** Runs JS in the page, or in the one in a frame of it that `where` (JS) is true of. */
  async evalIn<T>(where: string, expression: string): Promise<T> {
    for (const contextId of this.inside.toReversed())
      if (await this.eval<boolean>(where, contextId).catch(() => false))
        return this.eval(expression, contextId);
    throw new Error(`no page inside this one where ${where}`);
  }

  async eval<T>(expression: string, contextId?: number): Promise<T> {
    const r = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      ...(contextId !== undefined && { contextId }),
    });
    if (r.exceptionDetails)
      throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  async png(): Promise<Buffer> {
    return Buffer.from(
      (await this.send("Page.captureScreenshot", { format: "png" })).data,
      "base64",
    );
  }

  private mouse(type: string, x: number, y: number, held: boolean): Promise<unknown> {
    return this.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      ...(type === "mouseMoved" && !held ? {} : { button: "left", clickCount: 1 }),
      buttons: held ? 1 : 0,
    });
  }

  async click(x: number, y: number): Promise<void> {
    await this.drag([x, y], [x, y]);
  }

  /** Presses at `from`, moves to `to` in a few steps and lets go. */
  async drag(from: [number, number], to: [number, number]): Promise<void> {
    const steps = from[0] === to[0] && from[1] === to[1] ? 0 : 8;
    await this.mouse("mouseMoved", ...from, false);
    await sleep(60);
    await this.mouse("mousePressed", ...from, true);
    for (let i = 1; i <= steps; i++) {
      await sleep(40);
      const at = (a: number, b: number) => a + ((b - a) * i) / steps;
      await this.mouse("mouseMoved", at(from[0], to[0]), at(from[1], to[1]), true);
    }
    await sleep(60);
    await this.mouse("mouseReleased", ...to, false);
  }

  async key(key: string, code: string, keyCode: number): Promise<void> {
    const what = { key, code, windowsVirtualKeyCode: keyCode };
    await this.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...what });
    await sleep(60);
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...what });
  }

  close(): Promise<unknown> {
    return this.chrome.send("Target.closeTarget", { targetId: this.targetId });
  }
}
