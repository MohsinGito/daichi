# Dodge the Creeps

A small finished Godot game, made to show and test what Daichi does with one. Run from the creeps, grab the coins,
and stay close to danger: letting a creep pass right beside you is worth points. Coins taken one after another are
worth more each, and five make a shield that takes one hit. Every second it gets harder.

Drag anywhere, or use the arrow keys, WASD or a gamepad. Enter starts, Escape pauses.

It is made as Godot's own docs teach, for Godot 4.3 and newer:

| | |
|---|---|
| `game/` | the round (`main`), the player, the creeps and the coins: a scene with its script beside it |
| `ui/` | the screens, all with one theme (`theme.tres`) |
| `effects/` | the drifting hills (a shader), the shaking camera, bursts and rising words |
| `autoload/` | `Numbers` reads what is tuned from `dodge.tuning.json`; `Save` keeps the best score |

Open this folder in Daichi to try it:

- **Play → Scenarios:** the title, the first seconds, the middle of a swarm, each moment up close, the end of a round.
- **Play → Configs:** how fast everything is, how crowded it gets, and what coins are worth.
- **Play → Actions:** add score, give a shield, clear the field, can't be hit.
- **Scene view:** every `.tscn`, alone. What you move there is written into the file.

To run it on its own, open it in Godot.

## Whose work it is

It grew out of [Dodge the Creeps](https://github.com/godotengine/godot-demo-projects/tree/master/2d/dodge_the_creeps),
the game of Godot's first tutorial: code © 2017 KidsCanCode, MIT (`LICENSE`).

- The creeps and the player are from "Abstract Platformer" by [Kenney](https://www.kenney.nl/assets/abstract-platformer), CC0.
- The music is ["House In a Forest Loop"](https://opengameart.org/content/loop-house-in-a-forest) by
  [HorrorPen](https://opengameart.org/users/horrorpen), CC-BY 3.0.
- The font is Xolonium by Severin Meyer, SIL Open Font License 1.1 (`fonts/LICENSE.txt`).
- `game_over.wav` came with the tutorial's game. The other sounds, the coin and the icons were made for this one (CC0).
