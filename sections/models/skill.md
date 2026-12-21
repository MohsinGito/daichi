---
name: daichi-models
description: Load for any 3D model the game needs: props, weapons, vehicles, buildings, furniture, level pieces, 3D characters. Write its source (Sculta or Blender, both free), make it with `daichi model make`, look at its picture, fix, then use the .glb in the game. Also free model libraries and paid 3D services.
---

# Models

A 3D model is a small source file you write; Daichi makes it into the `.glb` the game loads and takes a
picture of it for you to check. Before you start, load the game's look (`direction-look`) for the style.

1. **Write** `.daichi/models/<id>/model.sculta` (Sculta) or `model.py` (Blender). The id has folders that say
   what it is: `props/crate`, `buildings/mill`.
2. **Make:** `daichi model make <id> [--view quad|iso|front|back|left|right|top]`. It writes
   `<models folder>/<id>.glb` (`project.json` `assets.models`, or `--to <folder>`) and
   `.daichi/models/<id>/preview.png`, and prints what the maker said: parts, size, problems.
3. **Look** at the picture. Change the source and make it again until it looks right.
4. **Use** it: a `mesh` node names the file (`daichi-play`); a 3D character registers it (`daichi-animation`).
   The Assets tab shows every model with a big preview.

## Ways to make one

- **Sculta** (`model.sculta`): free, nothing to install, about a second per make. Solid shapes built from
  primitives, lofts, sweeps, bevels and cuts, with colours and materials: props, weapons, furniture, buildings,
  vehicles, level pieces, anything low-poly. `daichi model sculta spec` prints its language,
  `daichi model sculta spec --topic deform|curves|uv|remesh|scene` the rest, and `daichi model sculta <args>`
  runs any Sculta command at the version Daichi uses. One unit is a metre; the `.glb` comes out Y-up for the
  game.
- **Blender** (`model.py`): free when the user has Blender installed. Daichi runs the script without opening
  Blender: save the `.glb` to `os.environ["DAICHI_MODEL_OUT"]` (`bpy.ops.export_scene.gltf(filepath=…)`) and
  render the picture to `DAICHI_MODEL_PREVIEW`. Use it for what Sculta can't do: soft or sculpted shapes,
  characters, rigs and animation clips, UVs and textures. If the user has Blender's MCP connected to you, its
  tools work in their open Blender; save the result to the game the same way.
- **Free libraries:** Poly Haven (`api.polyhaven.com`, CC0) has ready models, textures and skies. Put a
  downloaded model in the models folder and note where it came from and its licence in
  `.daichi/models/<id>/source.md`.
- **Paid 3D services:** `daichi gen model "<what>" --out <file>.glb [--image <picture>]` uses one when the user
  has set it up in Settings. It says when none is.

Mix them when it helps: block out in Sculta and finish in Blender, or start from a library model.

## For a task

A release task can ask for models: checklist items tagged `[models]`, listed by `daichi task requests models`.
Tick one with the `.glb` files you made as evidence: `daichi task tick <task> <n> --evidence "…"`.
