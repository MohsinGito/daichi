// biome-ignore-all lint/correctness/noUnusedVariables: the scripts this is put in front of use them
// What every headless Chrome script shares (replay.js, headless.js, intake's har.js): reading the
// request, launching Chrome with a throwaway profile, talking DevTools. Rust puts this text in
// front of each script, so the functions below are in the script's own scope.
// Run under node 22+ (global WebSocket, fetch).

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

/** This much of what Chrome says is kept, for when it doesn't start. */
const CHROME_SAID = 1500;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => {
      data += c;
    });
    process.stdin.on("end", () => resolve(data));
  });
}

// Flags that keep timers and frames running at full speed in pages that aren't in front.
const FULL_SPEED = [
  "--disable-background-timer-throttling",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
];

const SIGNALS = ["SIGTERM", "SIGINT", "SIGHUP"];

/** Starts Chrome with a throwaway profile; `extra` are flags for this caller. Always muted. */
function launchChrome(exe, name, extra = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `daichi-${name}-`));
  const browser = { dir, said: "" };
  const chrome = spawn(
    exe,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${dir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--mute-audio",
      // Where no graphics card can draw, the processor does.
      "--enable-unsafe-swiftshader",
      ...extra,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const hear = (text) => {
    browser.said = (browser.said + text).slice(-CHROME_SAID);
  };
  chrome.stderr.on("data", hear);
  chrome.once("error", (error) => hear(error.message));
  // Daichi stops this script with TERM when it runs too long: take Chrome and its profile along.
  browser.stop = () => {
    chrome.kill("SIGKILL");
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
    process.exit(1);
  };
  for (const signal of SIGNALS) process.once(signal, browser.stop);
  return Object.assign(browser, { chrome });
}

/** Stops Chrome and removes its profile, with the folder its lock is in. */
async function closeChrome({ chrome, dir, stop }) {
  for (const signal of SIGNALS) process.off(signal, stop);
  chrome.kill("SIGKILL");
  await sleep(100);
  try {
    fs.rmSync(path.dirname(fs.readlinkSync(path.join(dir, "SingletonSocket"))), {
      recursive: true,
    });
  } catch {}
  fs.rmSync(dir, { recursive: true, force: true });
}

async function waitForPort(browser, timeoutMs) {
  const { chrome, dir } = browser;
  const file = path.join(dir, "DevToolsActivePort");
  const why = () => (browser.said.trim() ? `. It said:\n${browser.said.trim()}` : "");
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ended = chrome.exitCode ?? chrome.signalCode;
    if (ended !== null) {
      // Its last words may still be on their way.
      await sleep(50);
      throw new Error(`Chrome didn't start (${ended})${why()}`);
    }
    try {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      if (lines[0]?.trim() && lines[1]?.trim())
        return { port: lines[0].trim(), path: lines[1].trim() };
    } catch {}
    await sleep(100);
  }
  throw new Error(`Chrome didn't open its DevTools port${why()}`);
}

/** One DevTools connection; sessions are flattened (`sessionId` on each message). */
function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let nextId = 0;
    const pending = new Map();
    const listeners = new Set();
    ws.onmessage = (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      } else {
        for (const l of listeners) l(msg);
      }
    };
    ws.onerror = () => reject(new Error("can't talk to Chrome"));
    ws.onopen = () =>
      resolve({
        send(method, params = {}, sessionId) {
          const id = ++nextId;
          ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
          return new Promise((res, rej) => pending.set(id, { resolve: res, reject: rej }));
        },
        on(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        close() {
          ws.close();
        },
      });
  });
}

/** Chrome for the game's pages, connected (`cdp`). */
async function openChrome(exe, name) {
  const open = async (extra) => {
    const browser = launchChrome(exe, name, [
      "--hide-scrollbars",
      "--autoplay-policy=no-user-gesture-required",
      ...FULL_SPEED,
      ...extra,
    ]);
    try {
      const { port, path: wsPath } = await waitForPort(browser, 20_000);
      return Object.assign(browser, { cdp: await connect(`ws://127.0.0.1:${port}${wsPath}`) });
    } catch (error) {
      await closeChrome(browser);
      throw error;
    }
  };
  if (process.platform !== "linux") return open([]);
  // Headless Chrome on Linux never asks the graphics card by itself, and a 3D game crawls.
  const browser = await open(["--use-angle=gl-egl"]);
  const { gpu } = await browser.cdp.send("SystemInfo.getInfo");
  if (gpu.featureStatus.webgl === "enabled") return browser;
  // Without a card, asking for one leaves a page no WebGL at all.
  browser.cdp.close();
  await closeChrome(browser);
  return open([]);
}

// The timer is cleared once the promise settles, so a finished run exits at once.
function withTimeout(promise, ms, what) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${what} timed out`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}
