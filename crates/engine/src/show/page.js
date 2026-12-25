// One hidden page of the game that stays open between commands (`show/page.rs`). Run under node
// 22+, after `chrome.js`. It ends, and Chrome with it, when nobody asked for anything for a while,
// or as soon as Daichi's end closes, whatever it is doing.
//
// argv:   Chrome's path
// stdin:  a line of JSON for each thing to do: { do: "open", url, width, height, dpr, touch },
//         { do: "shot", file }, { do: "click", x, y }, { do: "move", x, y },
//         { do: "drag", x, y, to: [x, y], ms }, { do: "key", keys, ms }, { do: "eval", code };
//         "open" comes first, and once
// stdout: a line for each: { value?, error?, console }, `console` being what the page said since

const readline = require("node:readline");

const IDLE_MS = 10 * 60_000;
/** A page may wait for the game's own build. */
const LOAD_MS = 180_000;
const FRAME_MS = 16;
const LINES = 40;
const LINE_LENGTH = 600;

/** Keys with a name; a letter or a digit is itself. */
const KEYS = {
  Space: [" ", 32],
  Enter: ["Enter", 13],
  Escape: ["Escape", 27],
  Tab: ["Tab", 9],
  Backspace: ["Backspace", 8],
  Delete: ["Delete", 46],
  ShiftLeft: ["Shift", 16],
  ControlLeft: ["Control", 17],
  AltLeft: ["Alt", 18],
  ArrowLeft: ["ArrowLeft", 37],
  ArrowUp: ["ArrowUp", 38],
  ArrowRight: ["ArrowRight", 39],
  ArrowDown: ["ArrowDown", 40],
};

function keyOf(name) {
  const one = /^(?:Key|Digit)?([a-z0-9])$/i.exec(name)?.[1];
  if (one) {
    const upper = one.toUpperCase();
    const code = (/\d/.test(one) ? "Digit" : "Key") + upper;
    return { key: one.toLowerCase(), code, windowsVirtualKeyCode: upper.charCodeAt(0) };
  }
  const known = KEYS[name];
  if (!known)
    throw new Error(`no key ${name}: a letter, a digit, or ${Object.keys(KEYS).join(", ")}`);
  return { key: known[0], code: name, windowsVirtualKeyCode: known[1] };
}

const clip = (text) => (text.length > LINE_LENGTH ? `${text.slice(0, LINE_LENGTH)}…` : text);

class HiddenPage {
  constructor(cdp) {
    this.cdp = cdp;
    this.heard = [];
    cdp.on((msg) => {
      if (msg.sessionId === this.session) this.hear(msg);
    });
  }

  hear({ method, params }) {
    if (method === "Runtime.exceptionThrown") {
      const d = params.exceptionDetails;
      this.say("error", d.exception?.description ?? d.text);
    } else if (method === "Runtime.consoleAPICalled" && params.type !== "debug") {
      const text = params.args.map((a) => a.value ?? a.description ?? "").join(" ");
      this.say(params.type, text);
    } else if (method === "Log.entryAdded" && params.entry.level === "error") {
      const { text, url = "" } = params.entry;
      // Chrome asks for it by itself, and no game needs one.
      if (!url.endsWith("/favicon.ico")) this.say("error", `${text} ${url}`.trim());
    } else if (method === "Page.javascriptDialogOpening") {
      this.say("dialog", params.message);
      void this.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    }
  }

  say(level, text) {
    if (this.heard.length < LINES) this.heard.push(clip(`${level}: ${text}`));
  }

  send(method, params) {
    return this.cdp.send(method, params, this.session);
  }

  async open({ url, width, height, dpr, touch }) {
    this.touch = touch;
    const { targetId } = await this.cdp.send("Target.createTarget", { url: "about:blank" });
    const at = await this.cdp.send("Target.attachToTarget", { targetId, flatten: true });
    this.session = at.sessionId;
    for (const domain of ["Page", "Runtime", "Log"]) await this.send(`${domain}.enable`);
    await this.send("Emulation.setDeviceMetricsOverride", {
      width: Math.round(width),
      height: Math.round(height),
      deviceScaleFactor: dpr,
      mobile: false,
    });
    if (touch) await this.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await this.send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});
    const loaded = new Promise((resolve) => {
      const stop = this.cdp.on((msg) => {
        if (msg.sessionId !== this.session || msg.method !== "Page.loadEventFired") return;
        stop();
        resolve();
      });
    });
    const nav = await withTimeout(this.send("Page.navigate", { url }), LOAD_MS, "the page");
    if (nav.errorText) throw new Error(`can't open ${url}: ${nav.errorText}`);
    await withTimeout(loaded, LOAD_MS, "the page");
  }

  async shot({ file }) {
    const png = this.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    const { data } = await withTimeout(png, 20_000, "the picture");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(data, "base64"));
  }

  /** The mouse, or a finger on a page opened for `touch`: `down`, `move` or `up`. */
  async point(what, x, y) {
    if (what !== "move") this.down = what === "down";
    if (this.touch) {
      const type = { down: "touchStart", move: "touchMove", up: "touchEnd" }[what];
      const touchPoints = this.down ? [{ x, y }] : [];
      return this.send("Input.dispatchTouchEvent", { type, touchPoints });
    }
    const type = { down: "mousePressed", move: "mouseMoved", up: "mouseReleased" }[what];
    const button = what === "move" && !this.down ? {} : { button: "left", clickCount: 1 };
    const buttons = this.down ? 1 : 0;
    return this.send("Input.dispatchMouseEvent", { type, x, y, ...button, buttons });
  }

  async move({ x, y }) {
    if (this.touch) throw new Error("a finger moves only while it is down: drag");
    await this.point("move", x, y);
  }

  async click({ x, y }) {
    await this.drag({ x, y, to: [x, y], ms: 0 });
  }

  /** From one point to another in `ms`; to the same one, it holds there. */
  async drag({ x, y, to, ms }) {
    if (!this.touch) await this.point("move", x, y);
    await this.point("down", x, y);
    // A game that looks once a frame sees it go down.
    await sleep(60);
    const start = Date.now();
    for (let part = ms > 0 ? 0 : 1; part < 1; ) {
      await sleep(FRAME_MS);
      part = Math.min(1, (Date.now() - start) / ms);
      await this.point("move", x + (to[0] - x) * part, y + (to[1] - y) * part);
    }
    if (ms > 0) await sleep(FRAME_MS);
    await this.point("up", ...to);
  }

  async key({ keys, ms }) {
    const all = keys.split("+").map(keyOf);
    const press = (type, key) => this.send("Input.dispatchKeyEvent", { type, ...key });
    for (const key of all) await press("rawKeyDown", key);
    await sleep(ms);
    for (const key of all.reverse()) await press("keyUp", key);
  }

  async eval({ code }) {
    const answer = async (asked) => {
      const { result, exceptionDetails: wrong } = await withTimeout(asked, 30_000, "it");
      if (wrong) throw new Error(wrong.exception?.description ?? wrong.text);
      return result;
    };
    const how = { awaitPromise: true, replMode: true };
    let result = await answer(this.send("Runtime.evaluate", { expression: code, ...how }));
    // What it gives may be a promise itself, and an object comes by its value.
    if (result.objectId)
      result = await answer(
        this.send("Runtime.callFunctionOn", {
          objectId: result.objectId,
          functionDeclaration: "function () { return this; }",
          awaitPromise: true,
          returnByValue: true,
        }),
      );
    return result.value ?? result.description ?? null;
  }
}

async function main() {
  const browser = await openChrome(process.argv[2], "page");
  try {
    const page = new HiddenPage(browser.cdp);
    const lines = readline.createInterface({ input: process.stdin });
    const idle = setTimeout(() => lines.close(), IDLE_MS);
    lines.once("close", () => closeChrome(browser).then(() => process.exit(0)));
    for await (const line of lines) {
      idle.refresh();
      const { do: what, ...ask } = JSON.parse(line);
      const done = {};
      try {
        done.value = await page[what](ask);
      } catch (error) {
        done.error = String(error.message ?? error);
      }
      done.console = page.heard.splice(0);
      process.stdout.write(`${JSON.stringify(done)}\n`);
    }
  } finally {
    await closeChrome(browser);
  }
  process.exit(0);
}

main().catch((error) => {
  process.stdout.write(`${JSON.stringify({ error: String(error.message ?? error) })}\n`);
  process.exit(1);
});
