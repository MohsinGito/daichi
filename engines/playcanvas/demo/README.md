# Tipsy Cargo

A small PlayCanvas game, made to show and test what Daichi does with one. Three ships come to the harbour, one after the
other, and a crane with a swinging rope loads them. Let go at the right moment: the crates are real bodies (Ammo's
physics), so a crooked tower tips over. What falls in the water costs a heart.

Tap, click or press Space to let go. A crate that lands in the middle of the one below is perfect, and each perfect one in
a row counts more. Every ship is narrower, rocks more, and has odder cargo than the one before.

Open this folder in Daichi to try it:

- **Play → Scenarios:** the title, a fresh ship, a tall tower with two hearts left, a perfect landing, a splash, the ship that
  sails off, both ends.
- **Play → Configs:** how the crane swings and how the cargo falls; hearts, points, grip and rocking.
- **Play → Actions:** let go perfectly, give a heart, end the loading, make the sounds again.
- **Scene view:** pick the pier, the buoy, the lighthouse or a word on the screen, and drag it: Daichi writes the new place in
  the code. The harbour is laid out in `src/harbour.ts`, the ships are a list in `src/ships.ts`.

To run it on its own:

```sh
npm install
npm run dev
```

It isn't part of Daichi's build. It's here as an example.

## What isn't ours

- `public/ammo/`: [ammo.js](https://github.com/kripken/ammo.js), Bullet's physics as WebAssembly, as PlayCanvas ships it with its
  starters. zlib licence, in `public/ammo/LICENSE`.
- `public/fonts/`: [Fredoka](https://github.com/hafontia/Fredoka-One), SIL Open Font License, in `public/fonts/OFL.txt`.

The pictures and the music are made for this game; the other sounds are written by `.daichi/actions/tools/make-sounds.action.ts`.
