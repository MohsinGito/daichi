<p align="center"><a href="docs/media/logo.png"><img src="docs/media/logo.svg" width="88" alt="Daichi"></a></p>

<h1 align="center">Daichi</h1>

<p align="center">
  <b>Your AI agent builds the game. You jump to any moment and tune it while it plays.</b><br>
  A free, open-source game editor for the coding agent you already use.
</p>

<p align="center">
  <a href="https://mosim-web.mohsin-iqbal0831.workers.dev/"><b>Download for Mac, Windows and Linux</b></a>
  &nbsp;·&nbsp;
  <a href="engines/phaser/demo">Try the demo game</a>
  &nbsp;·&nbsp;
  <a href="docs/DEVELOPING.md">Build from source</a>
</p>

<p align="center"><img src="docs/media/animate.gif" width="900" alt="Rigged characters playing their moves on the Animate side of Daichi's character screen"></p>
<p align="center"><sub>Characters your agent painted, rigged and animated.</sub></p>

<p align="center"><img src="docs/media/scenarios.gif" width="900" alt="Jumping between scenarios: first wave, boss fight, shop, wave 3"></p>
<p align="center"><sub>One click to the first wave, the boss fight, the shop or wave 3, and it plays right there.</sub></p>

<p align="center">
  Free and MIT licensed · Works with Claude Code, Codex, OpenCode, Antigravity and more · Mac app signed and checked by Apple<br>
  Your game stays a plain game of its own engine, in your own folder: Phaser, Three.js, PixiJS, Babylon.js, PlayCanvas or Godot.
</p>

## No more agents working blind

Coding agents can write a whole game, but you can't see what they made until you play through it. Daichi
breaks your game into parts you can look at, jump to and change by hand: every level, fight, screen, hit
and character. Agents build into those parts, so their work shows up the moment it's done, and you steer
like a director instead of a tester.

## Jump anywhere

Stop replaying ten minutes to test the boss. Every fight, wave and screen the agent builds gets a
**Scenario**: one click starts the real game right there, fully playable. Chapters jump to each beat
inside it, and buttons like **Slam now** fire the big moment as often as you like.

<p align="center"><img src="docs/media/slam.gif" width="900" alt="Firing the Moth Queen's slam from the boss fight scenario"></p>

## Tune it while it plays

Boss health, run speed, jump height, wave size: the numbers that matter are **Configs**, live sliders
beside the running game. Drag one and feel the difference right away, no code and no restart.

<p align="center"><img src="docs/media/tune.gif" width="900" alt="Dragging the wind and windmill sliders while the wave plays"></p>

## Feel every hit

The beats a player feels (a hit, a crit, a coin pickup, a boss slam) are **Moments** you can fire as often
as you like and tune: shake, flash, squash, particles and sound. Each kind of moment gets a **recipe**,
its steps on one timeline from Light to Showpiece, and every agent reads it first, so the hundredth hit
feels as good as the first. The timeline is in Phaser and Three.js games for now; in the others you tune the
same beats with Configs.

<p align="center"><img src="docs/media/recipe-hit.gif" width="900" alt="The Hit recipe board: a crit and a normal hit playing beside its nine steps"></p>

## Characters that really move

Agents paint a character, split it into parts, put it on bones and animate it, planning each move frame
by frame like an animator. **Build** shows how the character stands, with its layers and joints; **Animate**
is where it moves. You see every bone, pose and key, and you can change them by hand too: move joints, bend
a picture, shape the curves, add hit boxes. The same moves play in your game.

<p align="center"><img src="docs/media/rig.png" width="900" alt="The Cowgirl's attack move in Animate, with its bones, poses and timeline"></p>

## And more

- **Every screen at once:** your game on phones, tablets and desktop side by side.
- **Releases:** a shared board for each release with pictures, storyboards and questions. Say "yes" or
  "not like this" and the agent picks it up.
- **Studio:** video ads, playable ads, store screenshots and trailers made from your real game.
- **Reskin:** the same game with a new look, story or pace.
- **Study, Design and Directions:** learn from games you love (an agent can even play one on a phone and
  film it), keep every doc of your game as a card, and set the style every agent follows.
- **Testing:** say what to test and agents play your game, even overnight, then show you what broke.
- **Economy, Progression, Live ops, Monetization and Retention** for running the game after launch.

## Try it

1. [Download Daichi](https://mosim-web.mohsin-iqbal0831.workers.dev/) and open it.
2. Open a game folder, or a demo game in this repo: [Phaser](engines/phaser/demo),
   [Three.js](engines/three/demo), [PixiJS](engines/pixi/demo), [Babylon.js](engines/babylon/demo),
   [PlayCanvas](engines/playcanvas/demo) or [Godot](engines/godot/demo).
3. Tell your agent what you want to make. You need one installed, like Claude Code or Codex.

If Daichi helps you, a star on GitHub helps other game makers find it.

---

Want to change Daichi itself? [docs/DEVELOPING.md](docs/DEVELOPING.md) has how to build it,
[CONTRIBUTING.md](CONTRIBUTING.md) how changes get in, and [SECURITY.md](SECURITY.md) how to report a
security problem privately. MIT licensed.
