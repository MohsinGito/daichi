# Contributing to Daichi

Thanks for wanting to help. This page says how changes get in and what we look for.

## How a change gets in

1. For anything bigger than a small fix, open an issue first and say what you want to do. It saves you
   from building something that won't be accepted.
2. Fork the repo, make a branch, and open a pull request against `dev`.
3. The checks run on Linux, macOS and Windows. All three must be green.
4. The maintainer reviews and merges. Nobody pushes to `dev` or `main` directly.

`dev` is where work collects. `main` only changes when a release goes out.

Keep a pull request to one thing. Small ones get reviewed fast.

## Get it running

[docs/DEVELOPING.md](docs/DEVELOPING.md#prerequisites) has the full list. The short version:

```sh
npm run setup   # checks your tools and installs what it can
npm run dev     # run the desktop app
```

Before you push, run what the checks run:

```sh
npm run lint && npm run typecheck && npm test
```

`npm run format` fixes most lint complaints. If you changed a Rust type the UI sees, run
`npm run gen:types` and commit the output.

## What we look for

Daichi hands AI agents the right tools and information, then gets out of their way. Changes that fit:

- **Keep it simple.** The smallest change that works. No extra layers, options or "just in case" code.
- **Tools, not rules.** Give agents a way to see and show their work. Don't add checks, gates or
  validators on what agents make.
- **Fix the real cause**, once, in the place it lives.
- **Daichi's code names no engine.** What it knows about one is in `engines/<id>/`, or in the game's `.daichi/engine/`.
- **Plugins stay plugins.** A new agent CLI, decoder, builder, platform or provider is one file plus one
  line in its `all()` list.
- **Rust:** no `unsafe`, `tracing` for logs, clippy must pass.
- **UI:** only `@/kit` components and token classes, no raw hex colors.
- **Electron security stays on** (`contextIsolation`, `sandbox`, no `nodeIntegration`).
- **Tests never call a real paid agent CLI.** Use a fake one through `settings.harnessPaths`.

[AGENTS.md](AGENTS.md) describes the layout of the code in more detail.

## Bugs, ideas and security

- Found a bug or have an idea? [Open an issue](https://github.com/MohsinGito/daichi/issues/new/choose).
- Found a security problem? Please don't open a public issue. See [SECURITY.md](SECURITY.md).

## License

Daichi is MIT licensed. By sending a pull request you agree your change is under the same license.
