<p align="center"><img src="docs/media/logo.svg" width="64" alt="Mosim"></p>

<h1 align="center">Mosim</h1>

<p align="center">
  <b>The game editor where AI agents build and you see everything.</b><br>
  Jump to any moment of your game, tune it while it runs, and watch your characters come alive.
</p>

<p align="center">
  <a href="https://github.com/MohsinGito/mosim/releases/latest"><b>Download for Mac, Windows and Linux</b></a>
  &nbsp;·&nbsp;
  <a href="demo/prairie-panic">Try the demo game</a>
  &nbsp;·&nbsp;
  <a href="#build-mosim-from-source">Build from source</a>
</p>

<p align="center"><img src="docs/media/animate.gif" width="820" alt="Rigged characters playing their moves in Mosim's Animate tab"></p>
<p align="center"><sub>Characters rigged and animated by agents in Mosim, shown in its Animate tab.</sub></p>

## No more agents working blind

Coding agents can write a whole game, but you can't see what they made until you play through it. Mosim
breaks your game into parts you can look at, jump to and change by hand: every level, fight, screen, hit
and character. Agents build into those parts, so their work shows up the moment it's done, and you steer
like a director instead of a tester.

Use the agent you already have: Claude Code, Codex, OpenCode and more. Your game stays a plain web game
(Phaser or Three.js) in your own folder.

## Jump anywhere

Stop replaying ten minutes to test the boss. Every fight, wave and screen the agent builds gets a
**Scenario**: one click starts the real game right there, fully playable.

<p align="center"><img src="docs/media/scenarios.gif" width="900" alt="Jumping between scenarios: first wave, boss fight, shop, wave 3"></p>

## Tune it while it plays

Boss health, run speed, jump height, wave size: the numbers that matter are **Configs**, live sliders
beside the running game. Drag one and feel the difference right away, no code and no restart.

<p align="center"><img src="docs/media/tune.gif" width="900" alt="Dragging the wind and windmill sliders while the wave plays"></p>

## Feel every hit

The beats a player feels (a hit, a crit, a coin pickup, a boss slam) are **Moments** you can jump to and
tune: shake, flash, squash, particles and sound, each in a file you control. Scenarios come with buttons
like **Slam now**, so you can fire the big moment as often as you like.

<p align="center"><img src="docs/media/slam.gif" width="900" alt="Firing the Moth Queen's slam from the boss fight scenario"></p>

## Teach the feel once

Great game feel is a recipe, not luck. In **Directions**, each kind of moment gets a recipe: its steps on
one timeline (sound, hit-stop, flash, burst, shake, number) and how much effort it deserves, from
**Light** to **Showpiece**. Every agent reads the recipe before it makes a moment, so the hundredth hit
feels as good as the first, and changing the recipe shows every moment that needs an update.

<p align="center"><img src="docs/media/feel-recipes.png" width="900" alt="The Feel direction: each recipe with a picture of its moment"></p>

<p align="center"><img src="docs/media/recipe-hit.gif" width="900" alt="The Hit recipe board: a crit and a normal hit playing beside its nine steps"></p>

<p align="center"><img src="docs/media/recipe-slam.gif" width="900" alt="The Boss slam recipe board: the slam playing beside its eleven steps"></p>

## Characters that really move

Agents paint a character, split it into parts, put it on bones and animate it, planning each move frame
by frame like an animator. You see every bone, pose and key in **Animation**, and the same rig plays in
your game.

<p align="center"><img src="docs/media/rig.png" width="900" alt="The Cowgirl's attack move with its bones, poses and timeline"></p>

## Every screen at once

See your game on phones, tablets and desktop side by side, and catch what breaks on each one.

<p align="center"><img src="docs/media/devices.gif" width="900" alt="The game playing on five devices side by side"></p>

## Plan it like a studio

Every release is a board you and the agents share: pictures, storyboards, notes and questions, grouped by
task. Say "yes" or "not like this" on anything, and the agent picks it up. Switch to **Tasks** to see each
feature and task, what's done, what's being built, and what's waiting on you.

<p align="center"><img src="docs/media/release-board.png" width="900" alt="The release board, grouped by task"></p>

<p align="center"><img src="docs/media/release-tasks.png" width="900" alt="The release's features and tasks with their progress"></p>

## Make the trailer, then a new look

**Studio** turns your game into video ads, playable ads, store screenshots, key art, trailers and social
posts. **Reskin** gives the same game a new look, story or pace: describe it, pick a style, then go part
by part.

<p align="center"><img src="docs/media/studio.png" width="900" alt="Studio: ads, store page and launch assets"></p>

<p align="center"><img src="docs/media/reskin.png" width="900" alt="Reskin: describe the new skin"></p>

## And the rest of making a game

- **Study:** bring in a game you love and see how its screens, systems and best moments are put together.
- **Design:** your game's plan and rules, written so every agent follows them.
- **Look, UI, VFX, Animation, Audio and Writing directions:** recipes like the Feel ones, for every part of the game's style.
- **Economy, Progression, Live ops, Monetization, Retention:** run the game after launch.

## Try it

1. [Download Mosim](https://github.com/MohsinGito/mosim/releases/latest) and open it.
2. Open a game folder, or the [demo game](demo/prairie-panic) in this repo.
3. Tell the agent what you want to make.

---

# Build Mosim from source

The plan lives in [`docs/plans`](docs/plans).

## What's here

| Area | Status |
| --- | --- |
| **The Mosim Engine** (plan doc 02) | Index, Direction, Sections, brief compiler, free checks and sync-back, in Rust, behind the daemon and the `mosim` CLI |
| **The product shell** (plan doc 01, 13) | Activity bar, title and status bars, ⌘K palette, keep-alive area host, Make dock, light and dark themes |
| **Areas** | Game (Roadmap, Direction, Docs), Board, Play (Scene and Game views), Make: Characters, Art, UI (real-render gallery, flows, kit + slice editor), Feel, Audio, Studio; Monetization, Agents (brief inspector), Settings |
| **Later** | Agent session runner (doc 10), Live ops and Monetization views (doc 09) |

```
crates/project   mosim-project: project.json, folders, content kinds, JSON Schemas, devices
crates/index     mosim-index: SQLite index, tree-sitter code scan, where/uses/missing/map
crates/engine    mosim-engine: Direction, Sections, brief compiler, checks + UI lint, kit, agent files
crates/core      mosim-core: the daemon (HTTP, MessagePack WebSocket RPC + topics, watcher)
crates/cli       `mosim` binary: serve, init, and the agent commands
apps/web         React UI (browser + desktop): app shell, areas, Make dock, kit
apps/desktop     Electron main + preload; runs the core as a sidecar with a per-launch token
schemas/         JSON Schemas for every content file (embedded in the binary)
sections/        Built-in section manifests, agent skills and the core brief
runtime/         The game-side code: the content loader games copy in, the dev link, the 2D rig, and the
                 legacy @mosim/runtime
```

## The engine in one minute

Mosim reads a game as it is: its own code and the content files it ships (`<id>.screen.json`,
`<id>.actor.json`, `<id>.feel.json`, `<id>.tuning.json`, `theme.json`, read by a loader the game owns), and
`.mosim/` (what Mosim knows: Direction, docs, board, Scenarios; `local/` is git-ignored). Games made before
that keep their content in `.mosim/content/` and import `@mosim/runtime`.

- **Index.** Every content definition, every loader call in code (`content.screen(this, 'shop')`,
  `content.feel(this, 'crit')`) and plain engine key (`this.sound.play('jump')`), exported symbols, folder roles and assets, in `.mosim/local/index.db`, refreshed
  incrementally on file change.
- **Direction.** Short taste cards with a token budget, goldens (starred items agents match), and
  learned lines agents propose with `mosim direction learn` and the user accepts.
- **Sections.** Every area has a manifest, an agent skill and jobs, each run by the coding or art agent.
  `mosim init`/`install` puts the skills in `.claude/skills/`, one short block in `CLAUDE.md`, and
  permission rules that block reading build output and any release command.
- **Brief compiler.** Core guide, game card, Direction, section (cached prefix), then the target with
  its uses, goldens and lint, then the task. About 1.6k tokens for a UI tweak; budget 4k.
- **Free checks.** Gate (the game's own commands), schema, refs and a static UI lint over every
  layout × state × device (raw font sizes, unknown styles and slices, text below a readable size in
  real device pixels, touch targets, missing states and bindings, overflow estimates). Failures
  become a short nudge for the same session.

Try it on a game (`-C` points at its folder):

```sh
cargo run -p mosim-cli -- where shop -C path/to/game
cargo run -p mosim-cli -- missing -C path/to/game
cargo run -p mosim-cli -- check --gate -C path/to/game
cargo run -p mosim-cli -- brief ui tweak -t ui:shop@long --task "titles feel small" -C path/to/game
cargo run -p mosim-cli -- explain ui.anchors
```

Every command takes `--json`. In a game folder, `-C` is not needed: commands find the nearest
`.mosim/project.json`.

## Stack

| Area | Tech |
| --- | --- |
| Core and CLI | Rust (edition 2024), tokio, axum, rusqlite, tree-sitter, notify, jsonschema, rmp-serde, ts-rs, clap |
| Web UI | React 19, TypeScript (strict), Vite, Tailwind v4 with Mosim tokens, Radix, cmdk, TanStack Query and Virtual, Zustand, react-resizable-panels |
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
                # puts the `mosim` command on your PATH, and says what to run for the rest
```

After that, open a new terminal and `mosim setup` (or `mosim init` inside this repo) re-runs it;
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
| `npm run gen:types` | Regenerates TS types from Rust (`apps/web/src/generated/`) |

The CLI can also run on its own:

```sh
cargo run -p mosim-cli -- --version
cargo run -p mosim-cli -- serve            # API + built web UI from apps/web/dist on :7420
```

### Configuration

| Env var | Flag | Default |
| --- | --- | --- |
| `MOSIM_HOST` | `--host` | `127.0.0.1` |
| `MOSIM_PORT` | `--port` | `7420` (`0` picks a free port) |
| `MOSIM_DATA_DIR` | `--data-dir` | `~/.mosim` (recent projects, settings) |
| `MOSIM_TOKEN` | `--token` | none; when set, `/ws` and `/f` require `?token=` (the desktop app always sets one) |
| `MOSIM_WEB_DIR` | `--web-dir` | `web/` next to the binary, then `./apps/web/dist` |
| `RUST_LOG` | | `info` |

## Build and distribute

| Command | Output |
| --- | --- |
| `npm run build` | `apps/web/dist`, `target/release/mosim`, `apps/desktop/dist` |
| `npm run dist` | Runs `build`, then makes an installer for the current OS in `apps/desktop/release/`: `.dmg` (macOS), NSIS `.exe` (Windows), `.AppImage` + `.deb` (Linux) |

The installer bundles the release `mosim` binary as `resources/bin/mosim[.exe]` and the web UI as
`resources/web`. On Linux the app's executable is `mosim-desktop`, so it doesn't clash with the
`mosim` CLI. Builds are unsigned and use the default Electron icon. Add icons under
`apps/desktop/build/` and set up code signing before you ship.

### Releases and auto-update

The desktop app updates itself with `electron-updater` (`apps/desktop/src/main/updater.ts`). It
checks the newest release of this GitHub repo (`publish` in `electron-builder.yml`) on startup and
every 4 hours, downloads only the changed blocks, and installs on restart. Every installed copy
keeps that owner and repo, so don't reuse the name for another repo if this one moves.

Work collects on `dev`; `main` only changes when a release goes out. To release, raise `version`
in `apps/desktop/package.json`, add the version's entry to [CHANGELOG.md](CHANGELOG.md), and open a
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
`MOSIM_UPDATE_URL=http://127.0.0.1:8080`. `MOSIM_DISABLE_UPDATES=1` turns updates off.

Builds aren't signed with a certificate yet. macOS builds are signed ad hoc so they open on Apple
Silicon after the user allows them in System Settings; macOS updates only work for signed and
notarized builds. electron-builder reads `CSC_LINK`, `CSC_KEY_PASSWORD` and the `APPLE_*`
notarization variables from the environment.

CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests and the web and Electron builds on
macOS, Windows and Linux.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how changes get in, and [SECURITY.md](SECURITY.md) to report a
security problem privately.
