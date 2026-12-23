# Glimmer Lagoon

A small Three.js game, made to show and test what Daichi does with one. A skiff gathers twelve crystals from a
lagoon before the light is gone, while four drones fly their rounds. Everything is plain shapes; the sounds are
made by a script.

Steer with the arrows, WASD or a finger. Space (or a second finger) boosts, Enter starts, Escape goes back to the
title. The clock starts when you first steer. Crystals scooped soon after each other build a chain, up to five
times the points. Three drone hits sink the skiff.

Open this folder in Daichi to try it:

- **Play → Scenarios:** the title, a fresh round, the last seconds, a crystal or a drone hit up close, every ending.
- **Play → Configs:** the skiff's speed, grip, boost and reach; the round's light, hull, drones and points.
- **Play → Actions:** add light, end the round, make the sounds again.
- **Screens, actors and moments** are files in `src/content/`. The lagoon itself is laid out in `src/level.ts`: the
  content loader has no scene files for Three.js.

A round is the same every time: it stands still until the first steer and runs in fixed steps, so a Scenario always
comes to rest on the same picture.

To run it on its own:

```sh
npm install
npm run dev
```

It isn't part of Daichi's build. It's here as an example.
