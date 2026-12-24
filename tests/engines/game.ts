/** One game under test: a fresh copy of it, its dev server, and its page the way the app opens it. */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import type { Chrome, Page } from "./chrome.ts";
import { Daichi, freePort } from "./daichi.ts";
import { sleep, until } from "./wait.ts";

/**
 * What a test says about its game (`engines/<id>/test/<name>.game.ts`, or `own/<name>.game.ts` for
 * one that brings its engine itself). JS runs in the game's page; it may give a promise.
 */
export interface GameTest {
  /** The game's folder, from the repo's root. */
  from: string;
  /** Changes the copy before it starts. */
  prepare?: (dir: string) => void;
  /** The folder with its `package.json`, when that isn't the game's own. */
  web?: string;
  /** JS: the game's own time in milliseconds. */
  clock: string;
  /** A Scenario where things stand still, to look at them. */
  still: string;
  /**
   * JS that ends the running game, so another can start in the same page. Left out: its page is
   * made for it by its engine's folder, holds one game, and is nothing without Daichi.
   */
  end?: string;
  /** Its engine's time isn't the page's (it has the hook `pause`): the test can't hold it. */
  ownTime?: boolean;
  /** The file its page loads. Left out: `src/main.ts`. */
  main?: string;
  /** Things to click in a paused Scenario: by Scenario, their names in the tree. */
  click: Record<string, string[]>;
  /** A Scenario with inputs, what to set, and JS that reads it back from the game. */
  inputs?: { scenario: string; inputs: Record<string, unknown>; read: string };
  /** A key the player presses (`["ArrowRight", "ArrowRight", 39]`). */
  press: [key: string, code: string, keyCode: number];
  /** A knob: its config, its dotted path, a new value, and JS that reads what the game uses. */
  knob?: { config: string; path: string; value: number; read: string };
  /** A moment to preview. */
  moment?: string;
  /** Edits in Scene view. */
  edit: EditTest;
  /**
   * Parts of the content loader to add to this copy of the game (one with no economy or catalog
   * yet) and use there; `uses`: more to try with them, as JS that gives an answer.
   */
  parts?: { add: string[]; uses?: Record<string, string> };
  /** A code file of the game to touch. */
  code: string;
  /** A remark to add there. Left out: `// changed`. */
  remark?: string;
  /** Where its own build is. Left out: `dist`. */
  out?: string;
  /** A picture its content names, one to put in its place, and JS that reads its width in the game. */
  image?: { file: string; by: string; read: string };
  /** Pictures of the app: a name and the address after `#/`. */
  pictures: Record<string, AppPicture>;
}

export interface EditTest {
  /**
   * What Scene view opens alone, as the app names it (`scene:arena`), and a thing to drag there.
   * `along`: where to take hold of it, from its left (0) to its right (1). A screen's thing has its
   * anchor's handle in the middle, so there a drag moves the anchor and not the thing. A 3D thing is
   * held by its red arrow, which starts in the middle and ends beside it (more than 1). `also`: a
   * second thing to click and drag. In a scene file of the engine's own the dragged thing is written
   * there.
   */
  views: Record<string, { thing?: string; along?: number; also?: string }>;
  /** A thing to pick in the running game, in a Scenario, and an X to type in. */
  playing: { scenario: string; thing: string; x: number };
  /** An actor dropped in the first view, by its content name. */
  drop?: { view: string; actor: string };
  /** A screen's sample state to show. */
  state?: { layout: string; state: string };
  /** Objects the game's code made, in a Scenario: their names, their file, and an X to type in. */
  codeMade?: { scenario: string; file: string; things: string[]; x: number };
}

export interface AppPicture {
  /** The address after `#/`. */
  at: string;
  /** The game or Scene view that must stand still on the picture. */
  session?: "game" | "scene";
  /** Pauses Play's game first. */
  pause?: boolean;
  /** Clicks the middle of this thing in Scene view first. */
  click?: string;
}

/** Whether a Scenario is there, or why it isn't. */
export interface Opened {
  id: string;
  ok: boolean;
  reason?: string;
  at: number;
}

/** The size and shape every game page has: a small phone lying down. */
export const PHONE = { width: 667, height: 375, scale: 2 };

export interface OpenAs {
  session?: string;
  scenario?: string;
  inputs?: Record<string, unknown>;
  edit?: boolean;
}

export class Game {
  readonly test: GameTest;
  readonly dir: string;
  readonly daichi: Daichi;
  readonly page: Page;

  private constructor(test: GameTest, dir: string, daichi: Daichi, page: Page) {
    this.test = test;
    this.dir = dir;
    this.daichi = daichi;
    this.page = page;
  }

  /** A fresh copy of the game in `dir` (its packages stay from the last run), opened in Daichi. */
  static async start(
    repo: string,
    dir: string,
    host: string,
    chrome: Chrome,
    test: GameTest,
  ): Promise<Game> {
    copy(join(repo, test.from), dir, test.prepare);
    const file = join(dir, ".daichi/project.json");
    const project = JSON.parse(readFileSync(file, "utf8"));
    project.run.client.port = await freePort();
    writeFileSync(file, JSON.stringify(project, null, 2));
    const daichi = await Daichi.open(host, dir);
    return new Game(test, dir, daichi, await chrome.page(PHONE, test.ownTime));
  }

  /** Starts the dev server the way Play does; whether it answers. */
  async serve(): Promise<boolean> {
    await this.daichi.rpc("proc.start", { project: this.daichi.project.id, name: "client" });
    return Boolean(await until(() => this.daichi.proc.portOpen, 60_000));
  }

  /** The folder its web page is built in. */
  get web(): string {
    return join(this.dir, this.test.web ?? "");
  }

  get address(): string {
    return `http://localhost:${this.daichi.proc.port}/`;
  }

  /** The address the app opens the game at. */
  url({ session = "game", scenario, inputs, edit }: OpenAs = {}): string {
    const q = new URLSearchParams({ daichi: "game", device: "iphone-se", safe: "0,20,0,20" });
    if (scenario) q.set("scenario", scenario);
    if (scenario && inputs) q.set("inputs", JSON.stringify(inputs));
    if (edit) q.set("edit", "1");
    q.set("daichiLink", this.link(session));
    return `${this.address}?${q}`;
  }

  link(session: string): string {
    const { id, link_token } = this.daichi.project;
    const q = new URLSearchParams({ project: id, session, token: link_token });
    return `ws://${this.daichi.host}/link?${q}`;
  }

  /** Opens a page as `session` and waits until the game there has joined; whether it did. */
  async goto(url: string, session = "game", ms = 15_000): Promise<boolean> {
    await this.page.leave();
    await until(() => !this.daichi.session(session)?.connected, 3000);
    await this.page.goto(url);
    return this.joins(session, ms);
  }

  /** Waits until the game in `session` has joined; whether it did. */
  async joins(session = "game", ms = 15_000): Promise<boolean> {
    const joined = await until(() => {
      const s = this.daichi.session(session);
      return s?.connected && s.engine;
    }, ms);
    return Boolean(joined);
  }

  /**
   * Opens the game; with a Scenario, waits until it is on. Then the test holds it a second later
   * (`clock.js`), or, with `edit`, Daichi does as soon as it is there.
   */
  async open(as: OpenAs = {}): Promise<boolean> {
    const session = as.session ?? "game";
    const since = Date.now();
    if (!(await this.goto(this.url(as), session))) return false;
    if (!as.scenario) {
      await this.frames(60);
      return true;
    }
    const done = await this.opened(session, as.scenario, since);
    if (as.edit && done?.ok)
      await until(() => this.status(session)?.scenario === as.scenario, 15_000);
    else await this.stops();
    await this.settle();
    return done?.ok ?? false;
  }

  /** The answer that came after `since` about Scenario `id`. */
  async opened(
    session: string,
    id: string,
    since: number,
    ms = 20_000,
  ): Promise<Opened | undefined> {
    return await until(() => {
      const o = this.daichi.session(session)?.opened as Opened | null | undefined;
      return o?.id === id && o.at >= since ? o : undefined;
    }, ms);
  }

  /** Waits until the test holds the game: some frames after a Scenario is there. */
  stops(): Promise<void> {
    return this.page.eval("__clock.stops()");
  }

  /** Lets the game run by itself again. */
  go(): Promise<void> {
    return this.page.eval("__clock.go()");
  }

  status(
    session = "game",
  ): { paused: boolean; layouts: string[]; scene?: string; scenario?: string } | undefined {
    return (this.daichi.session(session)?.status ?? undefined) as never;
  }

  /** This many frames of the game, while the test holds it; else of the page. */
  frames(n: number): Promise<void> {
    return this.page.eval(`window.__clock ? __clock.frames(${n}) : undefined`);
  }

  /** Lets what the game reported reach the daemon's topics (sent on at most 4 times a second). */
  async settle(): Promise<void> {
    await sleep(700);
  }

  /** Pauses the page's game where it is. */
  async pause(): Promise<void> {
    await this.daichi.send("game", { type: "pause" });
    await until(() => this.status()?.paused, 5000);
    await this.page.eval("__clock.go(true)");
    await this.settle();
  }

  /** What `read` (JS) gives in the page, or why it couldn't. */
  async read(expression: string): Promise<unknown> {
    return this.page.eval(expression).catch((e: Error) => `error: ${e.message.split("\n")[0]}`);
  }

  file(path: string): string {
    return join(this.dir, path.replace(/^\//, ""));
  }

  async stop(): Promise<void> {
    await this.page.close();
    await this.daichi.rpc("proc.stop", { project: this.daichi.project.id, name: "client" });
    await this.daichi.rpc("project.close", { project: this.daichi.project.id });
    this.daichi.close();
  }
}

/** Copies the game, keeping the packages the last run installed when its lock file is the same. */
function copy(from: string, to: string, prepare?: (dir: string) => void): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(to))
    if (name !== "node_modules") rmSync(join(to, name), { recursive: true, force: true });
  cpSync(from, to, {
    recursive: true,
    filter: (path) => !["node_modules", "dist", "local"].includes(basename(path)),
  });
  const file = join(to, "package-lock.json");
  const lock = existsSync(file) && readFileSync(file, "utf8");
  const kept = join(to, "node_modules/.lock");
  if (lock && (!existsSync(kept) || readFileSync(kept, "utf8") !== lock)) {
    const npm = process.platform === "win32" ? "npm.cmd" : "npm";
    execFileSync(npm, ["ci", "--no-audit", "--no-fund"], { cwd: to, stdio: "inherit" });
    writeFileSync(kept, lock);
  }
  prepare?.(to);
}
