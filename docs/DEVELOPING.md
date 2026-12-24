# Build Daichi from source

For people who want to change Daichi itself. To make games, [download the app](https://github.com/MohsinGito/daichi/releases/latest).
The plan lives in [`plans`](plans).

## What's here

```
crates/project   daichi-project: project.json, folders, content kinds, JSON Schemas, devices
crates/index     daichi-index: SQLite index, tree-sitter code scan, where/uses/missing/map
crates/engine    daichi-engine: Direction, Sections, brief compiler, checks + UI lint, kit, agent files
crates/core      daichi-core: the daemon (HTTP, MessagePack WebSocket RPC + topics, watcher)
crates/cli       `daichi` binary: serve, init, and the agent commands
apps/web         React UI (browser + desktop): app shell, areas, Make dock, kit
apps/desktop     Electron main + preload; runs the core as a sidecar with a per-launch token
schemas/         JSON Schemas for every content file (embedded in the binary)
sections/        Built-in section manifests, agent skills and the core brief
engines/         One folder for each game engine, all the same shape: how Daichi joins a running game, Scene view, the
                 content loader a game copies in, a demo game, the games the engines' test plays
kit/             What runs in a game's page while Daichi has it open, for every engine (`@daichi/kit`). Never ships
runtime/         What a game ships, for every engine: content files, the 2D characters, economy, sound… (`@daichi/runtime`);
                 `tools/` is what Daichi does with the same code
tests/engines/   Plays the test games through a real Daichi and compares what it answers
```

[engines/README.md](../engines/README.md) has the shape of an engine's folder and which way imports go; what is still to come is in
[the plan](plans/engines/refactor.md).

## The engine in one minute

Daichi reads a game as it is: its own code and the content files it ships (`<id>.screen.json`,
`<id>.actor.json`, `<id>.feel.json`, `<id>.tuning.json`, `kit/`, and with a part of the loader `economy/`, `catalog/`,
`audio/`, read by a loader the game owns), and
`.daichi/` (what Daichi knows: Direction, docs, board, Scenarios; `local/` is git-ignored).

- **Index.** Every content definition, every loader call in code (`content.screen(this, 'shop')`,
  `content.feel(this, 'crit')`) and plain engine key (`this.sound.play('jump')`), exported symbols, folder roles and assets, in `.daichi/local/index.db`, refreshed
  incrementally on file change.
- **Direction.** Short taste cards with a token budget, goldens (starred items agents match), and
  learned lines agents propose with `daichi direction learn` and the user accepts.
- **Sections.** Every area has a manifest, an agent skill and jobs, each run by the coding or art agent.
  `daichi init`/`install` puts the skills in `.claude/skills/`, one short block in `CLAUDE.md`, and
  permission rules that skip reading build output and Daichi's own state.
- **Brief compiler.** Core guide, game card, Direction, section (cached prefix), then the target with
  its uses, goldens and lint, then the task. About 1.6k tokens for a UI tweak; budget 4k.
- **Free checks.** Gate (the game's own commands), schema, refs and a static UI lint over every
  layout × state × device (raw font sizes, unknown styles and slices, text below a readable size in
  real device pixels, touch targets, missing states and bindings, overflow estimates). Failures
  become a short nudge for the same session.

Try it on a game (`-C` points at its folder):

```sh
cargo run -p daichi-cli -- where shop -C path/to/game
cargo run -p daichi-cli -- missing -C path/to/game
cargo run -p daichi-cli -- check --gate -C path/to/game
cargo run -p daichi-cli -- brief ui tweak -t ui:shop@long --task "titles feel small" -C path/to/game
cargo run -p daichi-cli -- explain ui.anchors
```

Every command takes `--json`. In a game folder, `-C` is not needed: commands find the nearest
`.daichi/project.json`.

## Stack

| Area | Tech |
| --- | --- |
| Core and CLI | Rust (edition 2024), tokio, axum, rusqlite, tree-sitter, notify, jsonschema, rmp-serde, ts-rs, clap |
| Web UI | React 19, TypeScript (strict), Vite, Tailwind v4 with Daichi tokens, Radix, cmdk, TanStack Query and Virtual, Zustand, react-resizable-panels |
| Desktop | Electron (sandboxed renderer, context isolation), electron-builder |
| Tooling | Cargo + npm workspaces, Biome, Vitest, cargo-nextest, clippy pedantic, rustfmt, GitHub Actions |

## Prerequisites

- **Node.js 22** (`nvm use` reads `.nvmrc`) and npm 10+
- **Rust** via [rustup](https://rustup.rs). `rust-toolchain.toml` pins the version and components, so your machine and CI use the same compiler.
- **cargo-nextest** for Rust tests: `cargo install cargo-nextest --locked`
  (or a [prebuilt binary](https://nexte.st/docs/installation/pre-built-binaries/))
- Platform build tools for Rust: Xcode Command Line Tools (macOS), the MSVC build tools (Windows),
  `build-essential` or equivalent (Linux).

```sh
npm run setup   # (= bash scripts/setup.sh) checks all of the above, installs what it can,
                # puts the `daichi` command on your PATH, and says what to run for the rest
```

After that, open a new terminal and `daichi setup` (or `daichi init` inside this repo) re-runs it;
`--check` only reports.
`npm install` alone is enough if you already have the tools.

The first `npm run dev` or `npm run dist` downloads the Electron binary (about 100 MB) if npm
hasn't already.

## Development

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the core (debug), starts Vite, and opens Electron. Electron spawns the core on a free port. The UI hot-reloads, and the Electron main process restarts when its code changes. Re-run to pick up Rust changes. |
| `npm run dev:web` | Runs the core on port 7420 plus Vite. Open http://127.0.0.1:7421. Vite proxies `/health`, `/ws` and `/f` to the core. Open a game folder to try every area. |
| `npm run lint` | `cargo fmt --check`, clippy (warnings are errors), and Biome |
| `npm run format` | Applies rustfmt and Biome fixes |
| `npm run typecheck` | `tsc` in every workspace |
| `npm test` | `cargo nextest run` + Vitest |
| `npm run test:engines` | Plays real games through a real Daichi (below). Not part of `npm test`: it takes about 20 minutes |
| `npm run gen:types` | Regenerates TS types from Rust (`apps/web/src/generated/`) |

The CLI can also run on its own:

```sh
cargo run -p daichi-cli -- --version
cargo run -p daichi-cli -- serve            # API + built web UI from apps/web/dist on :7420
```

### Test the engines

`npm run test:engines` builds Daichi, starts one of its own (its own port and data folder), and plays every game in
`engines/*/test/*.game.ts` and `tests/engines/own/*.game.ts` (games that bring their engine themselves): each one copied to a temporary folder, started by Daichi, joined through the link, and opened in
the real app in a headless Chrome. It goes through everything Play and Scene view do with a running game and writes down what
came back: pause, step and speed, every Scenario on a fresh page and as a jump, Actions, a config dragged, reset, saved and
undone, pictures and clips, the console, clicking things, values, dragging in Scene view, values typed in the Inspector (of a
content file's thing, one made by code, one picked in the running game), hand edits written into code, what the app says when a
Scenario fails or the page isn't joined to Daichi, the content loader's parts (prices, products, sounds, marks) added and used,
and that a build of the game holds nothing of Daichi.

```sh
npm run test:engines                        # every game, compared with the answers in the repo
npm run test:engines -- phaser              # one engine, or one game: phaser/plain
npm run test:engines -- own                 # the game whose engine Daichi doesn't have: no Vite, no package.json
npm run test:engines -- --write             # keeps the new answers beside the game's .game.ts: <name>.answers.json
npm run test:engines -- --pictures <folder> # also compares its pictures (the app's, `daichi show`'s) with a folder's
```

- It says each answer that changed, and ends with an error when one did. **A change you didn't mean is a feature lost.** One you
  meant: look at it, then `--write`, so the diff shows it.
- The answers record what Daichi does, faults too ([the known ones](plans/engines/refactor.md#6-broken-today)). Repairing one changes an
  answer.
- New answers and the app's pictures of each run are in `target/test-engines/<engine>-<game>/`. Before a change, run it and copy the
  `pictures/` folders to one place as `<engine>-<game>/`; that place is what `--pictures` wants. Always look at them yourself too: an
  animated thing may differ by a frame.
- The game in `tests/engines/own/` is also taught to Daichi from nothing, by pressing **Teach it** in the app. The agent is a fake one (`tests/engines/teach.ts`), as in every test.
- Godot's games need Godot 4 with its web templates on this PC. Without it the test says so, skips them and passes; the same for any engine whose program isn't there.
- A game whose engine has its own time (`ownTime`) can't be held by the test: its Scenario to look at must stand still by itself.
- The page gets even frames, a fixed date and the same random numbers each time, and is looked at while it stands still at an
  exact frame (`tests/engines/clock.js`), so two runs on the same code give the same answers. **When they don't, something in
  Daichi depends on chance: find it.**
- To add a game: `engines/<id>/test/<name>.game.ts` says where it is and what to click, press and drag (`GameTest` in
  `tests/engines/game.ts`).
- It needs Google Chrome (`google-chrome`, or set `CHROME` to its path) and, the first time, the internet for the games'
  packages.

### Configuration

| Env var | Flag | Default |
| --- | --- | --- |
| `DAICHI_HOST` | `--host` | `127.0.0.1` |
| `DAICHI_PORT` | `--port` | `7420` (`0` picks a free port) |
| `DAICHI_DATA_DIR` | `--data-dir` | `~/.daichi` (recent projects, settings) |
| `DAICHI_TOKEN` | `--token` | none; when set, `/ws` and `/f` require `?token=` (the desktop app always sets one) |
| `DAICHI_WEB_DIR` | `--web-dir` | `web/` next to the binary, then `./apps/web/dist` |
| `RUST_LOG` | | `info` |

## Build and distribute

| Command | Output |
| --- | --- |
| `npm run build` | `apps/web/dist`, `target/release/daichi`, `apps/desktop/dist` |
| `npm run dist` | Runs `build`, then makes an installer for the current OS in `apps/desktop/release/`: `.dmg` (macOS), NSIS `.exe` (Windows), `.AppImage` + `.deb` + `.rpm` (Linux; the `.rpm` needs `rpmbuild`, from the `rpm` package on Ubuntu) |

The installer bundles the release `daichi` binary as `resources/bin/daichi[.exe]` and the web UI as
`resources/web`. On Linux the app's executable is `daichi-desktop`, so it doesn't clash with the
`daichi` CLI.

### Releases and auto-update

The desktop app updates itself with `electron-updater` (`apps/desktop/src/main/updater.ts`). It
checks the newest release of this GitHub repo (`publish` in `electron-builder.yml`) on startup and
every 4 hours, downloads only the changed blocks, and installs on restart. Every installed copy
keeps that owner and repo, so don't reuse the name for another repo if this one moves.

Work collects on `dev`; `main` only changes when a release goes out. To release, raise `version`
in `apps/desktop/package.json`, add the version's entry to [CHANGELOG.md](../CHANGELOG.md), and open a
pull request from `dev` to `main`. Merge it as a merge commit, not a squash, so the two branches
keep one history. The merge runs the workflow (`.github/workflows/release.yml`), which builds the
installers on macOS (Apple Silicon), Windows and Linux with that version, then publishes them as
the GitHub release `v0.2.0`. Its notes are the version's CHANGELOG entry, then the merged pull
requests. The release shows up only once every file is uploaded. Last, the workflow asks Cloudflare
to rebuild the website, with the deploy hook in the repo secret `WEBSITE_DEPLOY_HOOK`. A merge that
doesn't raise the version releases nothing. A version with a suffix (`0.3.0-beta.1`) is published
as a pre-release: only copies that already run a pre-release update to it.

**Actions → Release → Run workflow** (or `gh workflow run release.yml --ref main -f version=0.2.0`)
releases by hand, with the version you type.

To test an update locally, run `npm run dist` for an older and then a newer version
(`npx electron-builder --publish never -c.extraMetadata.version=0.2.0` in `apps/desktop`), serve
the folder with `npx serve apps/desktop/release -l 8080`, and launch the older installed build with
`DAICHI_UPDATE_URL=http://127.0.0.1:8080`. `DAICHI_DISABLE_UPDATES=1` turns updates off.

Release builds of the Mac app are signed with a Developer ID certificate and notarized by Apple
(the `MAC_CERT_*` and `APPLE_*` secrets in the release workflow); macOS updates only work for signed
and notarized builds. Windows and Linux builds aren't signed. electron-builder reads `CSC_LINK`,
`CSC_KEY_PASSWORD` and the `APPLE_*` notarization variables from the environment.

CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests and the web and Electron builds on
macOS, Windows and Linux, once: on each pull request into `dev`. A release (`dev` to `main`) reuses
that result and runs no tests again.

## Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md) for how changes get in, and [SECURITY.md](../SECURITY.md) to report a
security problem privately.
