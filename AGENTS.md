# AGENTS.md

Daichi is an AI game engine editor. This is a Cargo + npm workspace monorepo.

## Layout

- `crates/project` (`daichi-project`): `project.json`, `.daichi/`, the game's content files and their names, content kinds and
  `kind:id` refs, device presets, the JSON Schemas in `schemas/` (embedded with `include_str!`), and `EnginePack`: what
  the game's own `.daichi/engine/`, else `engines/<id>/`, says of its engine (`project.engine()`).
- `crates/index` (`daichi-index`): the SQLite index (`.daichi/local/index.db`), tree-sitter code scan, and the
  `where/uses/missing/map` queries. Bump `SCHEMA_VERSION` in `store.rs` when analyzers change.
- `crates/engine` (`daichi-engine`): Direction, Sections (built-ins from `sections/`), the brief compiler,
  free checks (gate, schema, refs, static UI lint), kit edits and affects, agent-file install.
  `engine_pack.rs` gives a game another engine, for the app and `daichi engine`.
  `bundles/` holds the programs it runs under `node` (layout lint, characters, retention, the Vite plugin, the page
  server for games that aren't on Vite) and the kit as one file for a page, generated from `runtime/tools/` and `kit/src/`
  by `npm run gen:bundles`; `npm test` fails when one is stale. `show/page.rs` drives a hidden page that stays open.
  `sessions/`: agent session records (`.daichi/local/sessions/<id>/`), transcript, snapshots/undo, command
  guard, cost. **Every agent CLI is a `Harness`** (`sessions/harness.rs`: command line, live input, stream
  parsing into `AgentEvent`s, resume, terminal attach, the roles it can fill); Claude Code, Codex, OMP, Pi,
  OpenCode and Antigravity are `claude.rs`, `codex.rs`, `omp.rs`, `pi.rs`, `opencode.rs` and `antigravity.rs`. A job runs as a role (`coding`, `art`) and `settings.agents` says which
  CLI fills each; Daichi never picks a model. A new CLI is one file plus one line in `harness::all()`; nothing
  else may know CLI flags.
- `crates/core` (`daichi-core`): the daemon. `server.rs` (HTTP, `/ws`, `/f/<project>/<path>`, CORS, token),
  `ws.rs` (MessagePack frames), `rpc.rs` (the RPC table: one line per method; it generates `rpc.ts`),
  `daemon/` (open projects, watcher, topics, handlers), `api.rs` (frames and RPC params).
  `daemon/sessions.rs` is the session runner: readers, timers and blocking checks post `RunnerEvent`s to
  one worker (never call back into the runner from a spawned task, or `Send` inference cycles).
  `daemon/pipeline.rs` (card pipeline, run queue, art status), `daemon/pty.rs` (terminals, `pty` frames),
  `daemon/procs.rs` (dev servers, process-tree kills), `daemon/link.rs` (the live link: what each open page of a game
  says), `daemon/peek.rs` (an agent's own hidden copy of the game, `daichi link`), `keys.rs` (API keys in the OS keychain).
- `crates/cli` (`daichi-cli`, binary `daichi`): `serve`/`daemon`, `init`, `install`, and the agent commands in
  `agent.rs`. Commands that need the running app (`open`, `art start`) find it via `~/.daichi/daemon.json`
  and call `POST /rpc` (`daemon_client.rs`); the rest run in-process.
- `apps/web` (`@daichi/web`): `src/app/` shell (areas registry, palette, title/status bars), `src/areas/` one
  folder per area, `src/dock/` the Make dock, `src/kit/` Daichi's components and `tokens.css`, `src/data/`
  the core client (`client.ts`), topics (`useTopic`) and RPC hooks. `src/generated/` is written by ts-rs.
- `engines/<id>/`: everything Daichi knows of one engine, the same shape in each and in a game's own `.daichi/engine/`
  ([engines/README.md](engines/README.md) has it, and which way imports go). No other folder names an engine, `sections/` neither (what an engine does its own way is in its `guide/`); the app asks
  `apps/web/src/data/engine.ts` what a game's engine can do.
- `kit/` (`@daichi/kit`): what runs in a game's page while Daichi has it open, for every engine: the live link, the page's
  time and sound, Scenarios, Actions, takes, recordings, the Vite plugin, the page server for the rest
  (`serveFolder.ts`). An engine only says where things are in the
  running game; `src/hooks.ts` is that contract, and `src/messages.ts` what the page and Daichi say to each other.
  `kit_copy.rs` writes it into the game's `.daichi/local/kit/`. It never ships.
- `runtime/` (`@daichi/runtime`): what a game ships, for every engine: content files and layout (`src/content/`), the 2D
  character player (`src/rig/`), and the parts economy, catalog, sound and retention (`src/parts/`). `daichi content add`
  (`crates/engine/src/loader.rs`) copies the engine's `loader/` and what it uses of `src/` into the game, so it reads
  as the game's own code and needs nothing of Daichi. `tools/` is what Daichi does with the same code; no game has it.
- `apps/desktop` (`@daichi/desktop`): Electron. `sidecar.ts` spawns the core with a per-launch token;
  `src/shared/bridge.ts` is the `DaichiBridge` type (core URL and token, folder picker, reveal).

## Commands

```sh
npm run dev          # core (debug) + Vite + Electron
npm run dev:web      # core on :7420 + Vite on :7421 (proxied)
npm run lint         # cargo fmt --check, clippy -D warnings, biome check
npm run format       # cargo fmt + biome check --write
npm run typecheck    # tsc in every workspace
npm test             # cargo nextest run --workspace, are the bundles current, vitest
npm run gen:types    # regenerate apps/web/src/generated from Rust
npm run gen:bundles  # regenerate crates/engine/bundles from kit/ and runtime/tools/
npm run build        # web dist, release core, Electron main
npm run dist         # build + electron-builder installer for the current OS
```

Run `npm run lint && npm run typecheck && npm test` before you consider a change done.

## How the pieces connect

- **Desktop:** Electron main finds a free loopback port, makes a random token, and spawns
  `daichi serve --no-web --exit-with-stdin --port N` with `DAICHI_TOKEN`. It passes the URL and token to the
  renderer via `additionalArguments`; the preload exposes them as `window.daichi`. In dev the binary is
  `target/debug/daichi` (override with `DAICHI_CORE_BIN`). Packaged, it is `resources/bin/daichi`.
- **Protocol:** one WebSocket per window. Frames are MessagePack (`ClientFrame`/`ServerFrame` in `api.rs`):
  `rpc` calls typed by the RPC table, and `sub` to topics (`projects`, `project/<id>`, `project/<id>/content`,
  `missing`, `checks`, `direction`, `board`, `docs`, `kit`, `sections`). A topic sends its full state on
  subscribe and after every change, so the UI never polls. Use `useTopic` for live data and `useRpc` for lookups.
- **Sessions:** `session.start` compiles the brief, spawns the harness, and streams `project/<id>/sessions`
  and `project/<id>/session/<sid>`. `STATUS: done` → the game's build runs once if its code changed (a failure goes
  back into the same session once) → `done`, and its CLI closes. A waiting CLI closes after 10 idle minutes. Replies resume. Test with a fake CLI
  via `settings.harnessPaths`, never a real paid CLI.
- **Watcher:** file changes refresh the index, re-run schema/refs/lint, and re-publish the watched topics.
  Writes from the CLI (`daichi direction learn`) reach the UI the same way.
- **CORS / WS origin:** the core trusts only `app://daichi` and loopback origins (`is_trusted_origin`
  in `server.rs`), plus same-origin WebSockets, and the token when set. A game's page has only its project's link
  token, which opens `/link` for that project and nothing else. Keep it that way.

## Conventions

- **Rust:** edition 2024. Workspace lints are clippy `pedantic` as warnings, CI denies warnings, and
  `unsafe_code` is forbidden. Use `thiserror` for library errors in `core` and `anyhow` at the
  binary/app edges. Use `tracing` for logs, never `println!`. Declare dependency versions once in the
  root `[workspace.dependencies]`.
- **Shared types:** derive `TS` with `#[ts(export)]` on any type the UI sees (in any crate), run
  `npm run gen:types`, and commit `apps/web/src/generated`. CI fails if it is stale. A new RPC method is one
  line in `rpc.rs` plus a handler in `daemon/handlers.rs`; blocking work goes through `blocking(...)`.
- **CLI output:** the agent commands print results with `println!` (that is their output, not logging);
  everything else logs with `tracing` to stderr. Keep output short: agents read it.
- **TypeScript:** strict, with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`
  (`tsconfig.base.json`). TS 7 has no `baseUrl` and `types` defaults to `[]`, so list ambient types
  explicitly. Use the `@/` alias for `apps/web/src`.
- **Formatting/lint:** Biome (2 spaces, double quotes, width 100). rustfmt (width 100).
- **UI:** follow plan doc 13. Areas use only `@/kit` components and token classes (`bg-surface`, `text-muted`,
  `border-line`, `text-accent`, `text-iris`…), never raw hex. AI is `iris`, user actions `accent`. Every empty
  state says what to do next. Lists that can grow use `VirtualList`. Dark is the default; light mirrors it.
  Kit components wrap `radix-ui`; if you start from a shadcn component, move it into `src/kit` and import
  `cn` from `@/lib/utils` (never install `cn`).
- **Live data:** topics via `useTopic` (`src/data/project.ts`); a view that shows a little of a busy topic
  reads only that (`useSessionLinks`). **Lookups:** `useRpc` (TanStack Query, never
  polled). **Client state:** Zustand stores in `apps/web/src/stores` (routes live in the hash: `#/ui/shop?state=long`).
- **Electron security:** keep `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
  The preload may only `require("electron")` (sandbox), so it can import types but not values from
  other files. Keep the bridge minimal and typed in `src/shared/bridge.ts`.
- **Electron version** is pinned exactly in `apps/desktop/package.json` because electron-builder needs a
  fixed version. Bump it deliberately.
- **Tests:** Rust integration tests go in `crates/*/tests` (run by nextest). Vitest files are `*.test.ts`
  next to the source.
