/**
 * The live link (doc 04): a small JSON WebSocket between the running game and Daichi. Daichi opens
 * the game's dev URL with `?daichi=<mode>&daichiLink=<ws url with token>`; the page connects, and
 * streams its tree, rects, logs and perf (`messages.ts`).
 */
import type { Rect } from "@daichi/runtime/content/layout";
import type { DaichiMessage, PageMessage } from "./messages";
import { names } from "./names";

type Handler<T extends DaichiMessage["type"]> = (msg: Extract<DaichiMessage, { type: T }>) => void;

/** What the page says, with its files as Daichi names them. */
function toDaichi(msg: PageMessage): PageMessage {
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
    case "issue":
      return { type: "issue", ...names.issue(msg) };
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

/** Set by every `Link`: how the engines' test tells a linked page, and a build without the link. */
const LINK_MARKER = "__daichi_live_link__";

export class Link {
  private ws: WebSocket | null = null;
  private queue: string[] = [];
  private handlers = new Map<string, Set<(msg: DaichiMessage) => void>>();
  private retry = 0;
  private closed = false;
  private pendingRects: Record<string, Rect> | null = null;

  constructor(private readonly url: string) {
    (globalThis as Record<string, unknown>)[LINK_MARKER] = true;
    this.connect();
  }

  private connect(): void {
    if (this.closed) return;
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      for (const m of this.queue.splice(0)) ws.send(m);
    };
    ws.onmessage = (e) => {
      let msg: DaichiMessage;
      try {
        msg = toPage(JSON.parse(String(e.data)) as DaichiMessage);
      } catch {
        return;
      }
      for (const h of this.handlers.get(msg.type) ?? []) h(msg);
    };
    ws.onclose = () => {
      this.ws = null;
      if (this.closed) return;
      // Daichi restarts or the project reopens: reconnect with backoff (max 5 s).
      const delay = Math.min(5000, 250 * 2 ** this.retry++);
      setTimeout(() => this.connect(), delay);
    };
  }

  /** A binary frame (an encoded video or sound chunk for Studio); dropped while not connected. */
  sendBinary(bytes: Uint8Array<ArrayBuffer>): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(bytes);
  }

  /** Bytes queued on the socket but not sent yet. */
  get buffered(): number {
    return this.ws?.bufferedAmount ?? 0;
  }

  send(msg: PageMessage): void {
    const text = JSON.stringify(toDaichi(msg));
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(text);
    else if (this.queue.length < 500) this.queue.push(text);
  }

  /** Rects are batched to one message per frame, and only sent when something changed. */
  sendRects(rects: Record<string, Rect>): void {
    const first = this.pendingRects === null;
    this.pendingRects = { ...(this.pendingRects ?? {}), ...rects };
    if (first) {
      requestAnimationFrame(() => {
        const r = this.pendingRects;
        this.pendingRects = null;
        if (r && Object.keys(r).length > 0) this.send({ type: "rects", rects: r });
      });
    }
  }

  on<T extends DaichiMessage["type"]>(type: T, handler: Handler<T>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    const h = handler as (msg: DaichiMessage) => void;
    set.add(h);
    return () => set.delete(h);
  }

  close(): void {
    this.closed = true;
    this.ws?.close();
  }
}
