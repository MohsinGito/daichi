# Gem Roller

A small Babylon.js game, made to show and test what Daichi does with one. A marble rolls over three courses in the
sky, takes every gem on the way and goes into the gate before the time is up. Windmills, ferries, a lift, jump pads
and sleepy bumbles are in its way.

Roll with the arrows or WASD, jump with Space. On a touch screen: a stick under the left thumb, jump under the right
one. Escape pauses. The clock starts when you first push. A star for reaching the gate, one for all gems, one for
the time.

Open this folder in Daichi to try it:

- **Play → Scenarios:** each course, and its hard places: at the ferry, before the pad, at the lift. The title, the
  pause and every ending.
- **Play → Configs:** how the marble pushes, grips and jumps, gravity, the bumbles, the camera, the sound.
- **Play → Actions:** take gems, fall off, straight into the gate.
- **Scene view:** press on an island, a bridge or a gem's line, move it, and the number changes in
  `src/courses/`.

The world is `src/course.ts`; each course is a plan in `src/courses/`. Physics is Havok, in fixed steps: a course
stands still until the first push, so a Scenario always comes to rest on the same picture.

To run it on its own:

```sh
npm install
npm run dev
```

It isn't part of Daichi's build. It's here as an example.

## Whose work is in it

- [Babylon.js](https://www.babylonjs.com) (Apache-2.0) and its [Havok plugin](https://www.npmjs.com/package/@babylonjs/havok) (MIT).
- The font is [Fredoka](https://github.com/hafontia/Fredoka-One), under the SIL Open Font License: `public/fonts/OFL.txt`.
- Everything else was made for this game: the sounds and the music by a script, the bumble from plain shapes, the
  icons by hand.
