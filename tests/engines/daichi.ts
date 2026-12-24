/**
 * A Daichi of the test's own (its data in a folder of its own, on a free port), and a client that
 * talks to it over `/ws` the way the app does: calls and topics.
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import type { DaichiMessage } from "@daichi/kit/messages";
import type { ActionsState } from "../../apps/web/src/generated/ActionsState";
import type { ConfigsState } from "../../apps/web/src/generated/ConfigsState";
import type { EditsState } from "../../apps/web/src/generated/EditsState";
import type { LinkSession } from "../../apps/web/src/generated/LinkSession";
import type { LinkState } from "../../apps/web/src/generated/LinkState";
import type { ProcInfo } from "../../apps/web/src/generated/ProcInfo";
import type { ProjectSummary } from "../../apps/web/src/generated/ProjectSummary";
import type { RetentionState } from "../../apps/web/src/generated/RetentionState";
import type { RpcMethod, RpcMethods } from "../../apps/web/src/generated/rpc";
import type { ScenariosState } from "../../apps/web/src/generated/ScenariosState";
import { sleep, until } from "./wait.ts";

/** What the test reads of a project, by topic. */
interface Parts {
  link: LinkState;
  procs: ProcInfo[];
  scenarios: ScenariosState;
  configs: ConfigsState;
  actions: ActionsState;
  edits: EditsState;
  retention: RetentionState;
}

const PARTS = ["link", "procs", "scenarios", "configs", "actions", "edits", "retention"] as const;

/** A port nothing listens on. */
export function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => done(port));
    });
  });
}

/** `daichi serve`, running until `stop()`. */
export class Server {
  private child!: ChildProcess;
  private readonly exe: string;
  private readonly web: string;
  private readonly env: NodeJS.ProcessEnv;
  private readonly log: string;
  /** `127.0.0.1:<port>` */
  readonly host: string;

  private constructor(repo: string, dir: string, port: number) {
    this.exe = join(repo, "target/debug", process.platform === "win32" ? "daichi.exe" : "daichi");
    this.web = join(repo, "apps/web/dist");
    this.log = join(dir, "daichi.log");
    this.host = `127.0.0.1:${port}`;
    this.env = {
      ...process.env,
      DAICHI_DATA_DIR: join(dir, "data"),
      DAICHI_HOST: "127.0.0.1",
      DAICHI_KEYCHAIN: "off",
      BROWSER: "none",
    };
  }

  /** What `daichi <args>` prints in a folder. */
  command(args: string[], cwd: string): string {
    const { stdout, stderr } = spawnSync(this.exe, args, { cwd, env: this.env, encoding: "utf8" });
    return stdout + stderr;
  }

  static async start(repo: string, dir: string): Promise<Server> {
    const server = new Server(repo, dir, await freePort());
    if (!existsSync(server.exe) || !existsSync(server.web))
      throw new Error("build first: cargo build -p daichi-cli && npm run build -w @daichi/web");
    await server.run();
    return server;
  }

  private async run(): Promise<void> {
    const out = openSync(this.log, "w");
    const port = this.host.split(":")[1] ?? "";
    const child = spawn(this.exe, ["serve", "--port", port, "--web-dir", this.web], {
      stdio: ["ignore", out, out],
      env: this.env,
    });
    closeSync(out);
    this.child = child;
    // However the test ends, also when it crashes. Daichi stops the games' servers itself.
    process.once("exit", () => child.kill("SIGTERM"));
    const up = await until(
      () =>
        child.exitCode !== null ||
        fetch(`http://${this.host}/health`).then(
          (r) => r.ok,
          () => false,
        ),
      15_000,
    );
    if (!up || child.exitCode !== null)
      throw new Error(`Daichi didn't start:\n${readFileSync(this.log, "utf8")}`);
  }

  /** Daichi ends and starts again, at the same address. */
  async restart(): Promise<void> {
    await this.stop();
    await this.run();
  }

  async stop(): Promise<void> {
    if (this.child.exitCode !== null) return;
    const ended = new Promise((done) => this.child.once("exit", done));
    this.child.kill("SIGTERM");
    await Promise.race([ended, sleep(5000)]);
    if (this.child.exitCode === null) this.child.kill("SIGKILL");
  }
}

/** One window's connection to a project. */
export class Daichi {
  private readonly topics = new Map<string, unknown>();
  private readonly waiting = new Map<
    number,
    { done: (v: never) => void; fail: (e: Error) => void }
  >();
  private ws!: WebSocket;
  private calls = 0;
  readonly host: string;
  project!: ProjectSummary;

  private constructor(host: string) {
    this.host = host;
  }

  static async open(host: string, game: string): Promise<Daichi> {
    const daichi = new Daichi(host);
    await daichi.connect(game);
    return daichi;
  }

  /** Connects, also again after Daichi restarted, and waits until it said what is in the project. */
  async connect(game = this.project.root): Promise<void> {
    this.topics.clear();
    const ws = new WebSocket(`ws://${this.host}/ws`);
    this.ws = ws;
    ws.onmessage = (e) => {
      const f = JSON.parse(String(e.data));
      if (f.t === "evt") this.topics.set(f.topic, f.data);
      if (f.t !== "res") return;
      const call = this.waiting.get(f.id);
      this.waiting.delete(f.id);
      if (f.err) call?.fail(new Error(f.err.message));
      else call?.done(f.ok as never);
    };
    ws.onclose = () => {
      for (const call of this.waiting.values()) call.fail(new Error("Daichi went away"));
      this.waiting.clear();
    };
    await new Promise((done, fail) => {
      ws.onopen = done;
      ws.onerror = () => fail(new Error(`no Daichi at ${this.host}`));
    });
    this.project = await this.rpc("project.open", { path: game });
    for (const part of PARTS)
      ws.send(JSON.stringify({ t: "sub", topic: `project/${this.project.id}/${part}` }));
    if (!(await until(() => PARTS.every((p) => this.part(p)), 10_000)))
      throw new Error("Daichi didn't say what is in the project");
  }

  rpc<M extends RpcMethod>(
    method: M,
    params: RpcMethods[M]["params"],
  ): Promise<RpcMethods[M]["result"]> {
    const id = ++this.calls;
    this.ws.send(JSON.stringify({ t: "rpc", id, method, params }));
    return new Promise((done, fail) => this.waiting.set(id, { done: done as never, fail }));
  }

  part<P extends keyof Parts>(part: P): Parts[P] {
    return this.topics.get(`project/${this.project.id}/${part}`) as Parts[P];
  }

  /** What a running game (session `game`, Scene view's `scene`) has said so far. */
  session(name: string): LinkSession | undefined {
    return this.part("link").sessions.find((s) => s.id === name);
  }

  /** Sends one game a message, as the app does. */
  async send(session: string, message: DaichiMessage): Promise<number> {
    const { delivered } = await this.rpc("link.send", {
      project: this.project.id,
      session,
      message: message as never,
    });
    return delivered;
  }

  /** The run command Play starts. */
  get proc(): ProcInfo {
    const proc = this.part("procs").find((p) => p.name === "client");
    if (!proc) throw new Error("project.json has no `client` run command");
    return proc;
  }

  close(): void {
    this.ws.close();
  }
}
