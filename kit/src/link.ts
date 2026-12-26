/**
 * The connection between the running page and Daichi (doc 04): JSON over a WebSocket at the
 * address Daichi opened the page with (`?daichiLink=`). What the page says is either how something
 * is (`tell`), which Daichi hears again when it comes back, or something that happened (`send`).
 * A page without an address has nobody to talk to, and everything here does nothing.
 */
import { clock } from "./head";
import type { DaichiMessage, PageEvent, PageState } from "./messages";
import { names } from "./names";

type Handler<T extends DaichiMessage["type"]> = (msg: Extract<DaichiMessage, { type: T }>) => void;

/** What the page says, with its files as Daichi names them. */
function toDaichi(msg: PageState | PageEvent): PageState | PageEvent {
  switch (msg.type) {
    case "tree":
      return {
        ...msg,
        nodes: msg.nodes.map((n) =>
          "file" in n.source
            ? { ...n, source: { ...n.source, file: names.toDaichi(n.source.file) } }
            : n,
        ),
      };
    case "patch":
      return { ...msg, file: names.toDaichi(msg.file) };
    case "issues":
      return { ...msg, issues: msg.issues.map(names.issue) };
    default:
      return msg;
  }
}

/** What Daichi says, with the files as the page names them. */
function toPage(msg: DaichiMessage): DaichiMessage {
  switch (msg.type) {
    case "patch":
      return { ...msg, file: names.toPage(msg.file) };
    case "reload":
      return {
        ...msg,
        files: Object.fromEntries(
          Object.entries(msg.files).map(([file, json]) => [names.toPage(file), json]),
        ),
      };
    default:
      return msg;
  }
}

/** Set by every `Link`: how the engines' test tells a joined page, and a build without the kit. */
const LINK_MARKER = "__daichi_live_link__";
/** Most events kept while Daichi is away. */
const QUEUE = 500;
const LONGEST_WAIT_MS = 5000;

export class Link {
  private ws: WebSocket | undefined;
  /** What Daichi knows, by kind, in the order it was first told: the hello comes first. */
  private readonly told = new Map<PageState["type"], string>();
  private queue: string[] = [];
  private readonly handlers = new Map<string, Set<(msg: DaichiMessage) => void>>();
  private retry = 0;

  constructor(private readonly url: string | undefined) {
    if (!url) return;
    (globalThis as Record<string, unknown>)[LINK_MARKER] = true;
    this.connect(url);
  }

  private connect(url: string): void {
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      for (const text of [...this.told.values(), ...this.queue.splice(0)]) ws.send(text);
    };
    ws.onmessage = (e) => {
      const msg = toPage(JSON.parse(String(e.data)) as DaichiMessage);
      for (const h of this.handlers.get(msg.type) ?? []) h(msg);
    };
    // Daichi restarts, or the project opens again: also while the game stands still.
    ws.onclose = () => {
      const wait = Math.min(LONGEST_WAIT_MS, 250 * 2 ** this.retry++);
      clock.real.setTimeout(() => this.connect(url), wait);
    };
  }

  private get open(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /** How something is now. Goes out when it differs from what Daichi knows. */
  tell(state: PageState): void {
    if (!this.url) return;
    const text = JSON.stringify(toDaichi(state));
    if (this.told.get(state.type) === text) return;
    this.told.set(state.type, text);
    if (this.open) this.ws?.send(text);
  }

  /** Something that happened. */
  send(event: PageEvent): void {
    if (!this.url) return;
    const text = JSON.stringify(toDaichi(event));
    if (this.open) this.ws?.send(text);
    else if (this.queue.length < QUEUE) this.queue.push(text);
  }

  /** A binary frame (an encoded video or sound chunk for Studio); dropped while not connected. */
  sendBinary(bytes: Uint8Array<ArrayBuffer>): void {
    if (this.open) this.ws?.send(bytes);
  }

  on<T extends DaichiMessage["type"]>(type: T, handler: Handler<T>): void {
    const set = this.handlers.get(type) ?? new Set();
    set.add(handler as (msg: DaichiMessage) => void);
    this.handlers.set(type, set);
  }
}
