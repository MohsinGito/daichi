/** The real app in a browser window, with a game in its Play tab or Scene view. */
import type { Chrome, Page } from "./chrome.ts";
import type { Daichi } from "./daichi.ts";
import { sleep, until } from "./wait.ts";
import { nodesOf, rectOf } from "./words.ts";

const WINDOW = { width: 1440, height: 900, scale: 1 };
/** Where a session's game is on screen, by its frame's name. */
const FRAME = { game: "Game view", scene: "Scene view" };

type Session = keyof typeof FRAME;

/** JS: the Inspector, found by its heading. */
const INSPECTOR = `(() => {
  let e = [...document.querySelectorAll("*")].find(
    (e) => !e.children.length && e.textContent === "Inspector",
  );
  while (e.offsetHeight < 200) e = e.parentElement;
  return e;
})()`;

export class App {
  readonly page: Page;
  private readonly daichi: Daichi;
  /** What the app was last sent to, and when. */
  private at = "";
  private since = 0;

  private constructor(page: Page, daichi: Daichi) {
    this.page = page;
    this.daichi = daichi;
  }

  static async open(chrome: Chrome, daichi: Daichi, ownTime?: boolean): Promise<App> {
    const page = await chrome.page(WINDOW, ownTime);
    const { id, root } = daichi.project;
    // The project this window shows, as if it had been opened here before.
    await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `if (location.host === ${JSON.stringify(daichi.host)}) {
        sessionStorage.setItem("daichi.project", ${JSON.stringify(id)});
        sessionStorage.setItem("daichi.projectPath", ${JSON.stringify(root)});
      }`,
    });
    return new App(page, daichi);
  }

  /** Loads the app afresh at an address after `#/`. */
  async go(at: string): Promise<void> {
    await this.page.leave();
    for (const session of ["game", "scene"] as const)
      await until(() => !this.daichi.session(session)?.connected, 3000);
    this.at = at;
    this.since = Date.now();
    await this.page.goto(`http://${this.daichi.host}/#/${at}`);
  }

  /** Waits until a session's game has joined, its Scenario if any is on, and it had time to draw. */
  async joined(session: Session): Promise<boolean> {
    const ok = await until(() => {
      const s = this.daichi.session(session);
      const opened = s?.opened as { at: number } | null | undefined;
      const on = !this.at.includes("scenario") || (opened && opened.at >= this.since);
      return s?.connected && s.engine && nodesOf(s).length > 0 && on;
    }, 20_000);
    // The app may load another page once it knows more of the project.
    await until(
      () =>
        this.inGame(session, "__clock.stops()").then(
          () => true,
          () => false,
        ),
      20_000,
    );
    await sleep(1000);
    return Boolean(ok);
  }

  /** Lets a stage's scene or actor run by itself again, as the user sees it. */
  letRun(): Promise<void> {
    return this.inGame("scene", "__clock.go()");
  }

  /** Runs JS in a session's page. */
  private inGame<T>(session: Session, expression: string): Promise<T> {
    const its = `decodeURIComponent(location.search).includes("session=${session}")`;
    return this.page.evalIn(its, expression);
  }

  /** Clicks a button by its words, or by its name if it is a picture, once nothing is over it. */
  async press(words: string): Promise<void> {
    const at = await until(
      () =>
        this.page.eval<[number, number] | null>(`(() => {
          for (const b of document.querySelectorAll("button")) {
            if ((b.innerText.trim() || b.ariaLabel) !== ${JSON.stringify(words)}) continue;
            const r = b.getBoundingClientRect();
            const at = [r.x + r.width / 2, r.y + r.height / 2];
            if (b.contains(document.elementFromPoint(...at))) return at;
          }
          return null;
        })()`),
      10_000,
    );
    if (!at) throw new Error(`the app has no button "${words}"`);
    await this.page.click(...at);
    await sleep(900);
  }

  /** Types into a box, found by what it says while it is empty, once it is there. */
  async fill(placeholder: string, text: string): Promise<void> {
    const found = await until(
      () =>
        this.page.eval<boolean>(`(() => {
          const box = document.querySelector(${JSON.stringify(`input[placeholder="${placeholder}"]`)});
          box?.focus();
          return Boolean(box);
        })()`),
      10_000,
    );
    if (!found) throw new Error(`the app has no box "${placeholder}"`);
    await this.page.send("Input.insertText", { text });
  }

  /** A point on what can be seen of a thing (its middle, or this far along it), in the window. */
  async point(session: Session, name: string, along = 0.5): Promise<[number, number]> {
    const s = this.daichi.session(session);
    const node = nodesOf(s).find((n) => n.name.includes(name) && n.visible && rectOf(s, n.id));
    const r = node && rectOf(s, node.id);
    if (!r) throw new Error(`${name} isn't drawn`);
    const frame = await this.page.eval<{ x: number; y: number; w: number; h: number; k: number }>(
      `(() => {
        const frame = document.querySelector('iframe[title="${FRAME[session]}"]');
        const r = frame.getBoundingClientRect();
        const { clientWidth: w, clientHeight: h } = frame;
        return { x: r.x, y: r.y, w, h, k: r.width / w };
      })()`,
    );
    const on = (from: number, size: number, all: number, share: number) => {
      const start = Math.max(0, from);
      return start + (Math.min(all, from + size) - start) * share;
    };
    return [
      frame.x + on(r.x, r.w, frame.w, along) * frame.k,
      frame.y + on(r.y, r.h, frame.h, 0.5) * frame.k,
    ];
  }

  /** Clicks a thing, in the running game with Pick pressed first; the name of what got selected. */
  async click(name: string, session: Session = "scene"): Promise<string | null> {
    if (session === "game") await this.press("Pick a thing in the game to see its values");
    await this.page.click(...(await this.point(session, name)));
    await sleep(900);
    return this.selected(session);
  }

  selected(session: Session = "scene"): string | null {
    const s = this.daichi.session(session);
    return nodesOf(s).find((n) => n.id === s?.selected)?.name ?? null;
  }

  /** What the Inspector shows for the selected thing: its boxes, what is only text, or its words. */
  async inspector(): Promise<object> {
    return this.page.eval(`(() => {
      const panel = ${INSPECTOR};
      const boxes = [...panel.querySelectorAll("input, [role=switch], [role=combobox]")].map((e) => {
        const label = e.getAttribute("aria-label") ?? e.getAttribute("placeholder");
        return label + ": " + (e.getAttribute("aria-checked") ?? (e.value || e.textContent));
      });
      const text = [...panel.querySelectorAll("output[aria-label]")].map(
        (e) => e.getAttribute("aria-label") + ": " + e.textContent,
      );
      if (boxes.length || text.length) return { boxes, text };
      return { says: panel.innerText.split("\\n").filter((t) => t.trim()) };
    })()`);
  }

  /** What the app says over the game's picture, or under it; with no picture, anywhere. */
  async over(session: Session): Promise<string | null> {
    return this.page.eval(`(() => {
      const frame = document.querySelector('iframe[title="${FRAME[session]}"]');
      // The app's page may only just be loading.
      if (!document.body) return null;
      const { left, right } = (frame ?? document.body).getBoundingClientRect();
      const says = [...document.querySelectorAll("[role=status], [role=alert]")].filter((e) => {
        const at = e.getBoundingClientRect();
        const x = at.x + at.width / 2;
        return at.width && x > left && x < right;
      });
      return says.map((e) => e.innerText.trim()).join(" / ") || null;
    })()`);
  }

  /** The names of the tabs the app shows in Play. */
  async tabs(): Promise<string[]> {
    return this.page.eval(`[...document.querySelectorAll("[role=tab], [role=radio]")]
      .filter((e) => e.offsetWidth)
      .map((e) => e.innerText.replace(/\\s*\\d+$/, "").trim())
      .filter(Boolean)`);
  }

  /** Whether a click in the middle of the game reaches it, with nothing of the app's over it. */
  async reaches(session: Session): Promise<boolean> {
    return this.page.eval(`(() => {
      const frame = document.querySelector('iframe[title="${FRAME[session]}"]');
      const r = frame?.getBoundingClientRect();
      return !!r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === frame;
    })()`);
  }

  /** Types into a box of an Inspector row, as a user does; whether there is such a box. */
  async type(row: string, label: string, text: string): Promise<boolean> {
    const found = await this.page.eval<boolean>(`(() => {
      const name = [...${INSPECTOR}.querySelectorAll("*")].find(
        (e) => !e.children.length && e.textContent === "${row}",
      );
      const box = name?.parentElement.querySelector('input[aria-label="${label}"]');
      box?.focus();
      box?.select();
      return Boolean(box);
    })()`);
    if (!found) return false;
    await this.page.send("Input.insertText", { text });
    await this.page.key("Enter", "Enter", 13);
    await sleep(1800);
    return true;
  }

  async drag(name: string, by: [number, number], along?: number): Promise<void> {
    const [x, y] = await this.point("scene", name, along);
    const steps = () => JSON.stringify(this.daichi.part("edits").undo);
    const before = steps();
    await this.page.drag([x, y], [x + by[0], y + by[1]]);
    // On a busy PC it takes longer until the change is written; some drags change nothing.
    await until(() => steps() !== before, 4000);
    await sleep(1200);
  }
}
