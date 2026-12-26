# Grumble Home

A small PixiJS game, made to show and test what Daichi does with one. A moss pangolin wants his bed, and there is a
good minute of woods in the way: logs and stones to jump, bats to stay under, beetles to stomp, glowcaps to take along.
He gets faster the nearer he is.

Space or the arrow up jumps (a short press hops), X or the arrow down stomps, also in the air. On a phone there are
two buttons, and a tap anywhere else jumps too. Escape goes back to the title.

Open this folder in Daichi to try it:

- **Play → Scenarios:** the title, the first steps, anywhere on the way, the last stretch, a stomp or a bump up close,
  both endings.
- **Play → Configs:** how fast he runs, how he jumps, how far a stomp reaches, how many hearts he has.
- **Play → Actions:** a heart back, go to a place on the way, make the sounds again.
- **Animation → Moss Pangolin:** his moves. His stomp lands on the beat "hit" of the move "attack": move the beat, and
  the beetles turn over earlier or later.

What stands on the way is drawn in letters in `src/course.ts`. The rules are in `src/run.ts`, everything seen is in
`src/view/`. A run stands still until he sets off, and then goes in steps of one length, so it is the same every time.

The pictures and the sounds were made for this game: the pictures by hand as SVG, the sounds by the Action "Make the
sounds". The pangolin is the one of Daichi's Phaser demo.

To run it on its own:

```sh
npm install
npm run dev
```

It isn't part of Daichi's build. It's here as an example.
