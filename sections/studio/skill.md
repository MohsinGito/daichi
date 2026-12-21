---
name: daichi-studio
description: Load when making or changing trailers, ads, store screenshots or other captures of the game.
---

# Studio

## Files

`.daichi/studio/<id>/`: one project per video, ad or screenshot set: `project.json` (format, devices, length),
a shot list, captures, and renders. Captures come from Game view devices, so screenshots match real screens.

## Shots

A shot list says what the player sees, the screen state or scene, the device, and the caption.
`ui:<id>@<state>` refs and scene ids capture the same shot again without playing.

## Captions

Captions follow the Writing card. Store-screenshot captions stay under six
words and readable at thumbnail size.

## Formats

Store screenshots per store size; ads in 9:16, 1:1 and 16:9; trailers 15-30 s.

## Pictures

Image ads, store screenshots, key art, icons, event art and social posts are layered pictures the user edits
in Studio's picture editor. You edit the same picture with `daichi pic`: each change shows in the user's editor
at once and is one step they can undo, so they can take over at any point.

- `daichi pic formats`, then `daichi pic new <format> [--template <id>] [--name "…"]` starts a design with every
  size of its format; `daichi pic show <image>` lists its layers, sizes, history and AI jobs.
- A work can hold several pictures, each a tab in the user's picture editor with its own layers, undo and
  export (a set of store screenshots is one work, a picture per screen). `daichi pic new <format> --into <work>`
  adds a fresh one, `daichi pic copy <image> [--name "…"]` a copy to change.
- `add-game <image> <shot>` places the game's own render (it stays live when the game changes), `add-picture`,
  `add-text`, `add-shape`; `set <image> <layer> <path> <json>`, `filter`, `remove`, `ops` (raw ops), `undo`.
- `daichi pic ai <image> <tool> ["words"] [--layer <id>]`: remove-background, subject, fill (`--area X,Y,W,H`),
  extend (`--pad L,T,R,B`), upscale, restyle, variations (`--count`), make. The art agent makes it by default;
  `--by openai-image` or `--by openrouter` is a paid call Daichi makes and adds to your session. It lands as new
  layers (the subject as a mask) and hides, never changes, the layer it worked on. `--again <job>` remakes one.
- `daichi pic save <image>` makes the picture file. `daichi pic export <image>` writes it as a plain image to
  Studio's exports (each version; a design's other sizes only with `--sizes header,…` or `--sizes all`). Export
  just the pictures the user names ("the second one", "all three"), each into the work it's in: exporting
  never makes a new work. Daichi's window draws them, so it must be open.

Pictures made for Studio follow Making pictures below.

## Videos

Video edits are what Studio's video editor opens. You make and change the same edit with `daichi video`: each
change shows in the user's editor at once and is one step they can undo, so they can take over at any point.
An `@work:edits/<id>` is that edit: change it, don't start another. Each edit is one work in Studio with its
own folder, `.daichi/studio/edits/<id>/`; whatever you make or bring in for it (generated clips, game shots,
music) goes in that folder, so the work holds everything it uses.

- `daichi video list` shows the edits and the places a video can be made for.
- `daichi video new [files…] [--format video-ad] [--size 1080x1920] [--name "…"]` starts one.
- `daichi video add <edit> <file> [--at S] [--from S --to S] [--for S] [--track id|new]` puts a Studio video,
  picture or sound on the timeline (seconds; default after the last clip of its track). Words:
  `add <edit> --text "…" [--style title|subtitle|caption|name|punch] [--at S] [--for S]`.
- `daichi video ops <edit> '<json>'` does anything else the editor can (move, trim, split, delete with
  ripple, set a clip's `transform`/`look`/`volume`/`fadeIn`/`transition`/`duck`/`speed`, effects, keys,
  markers, track mix). Times in ops are microseconds; `undo` steps back.
- `daichi video sound <file>` gives a song's tempo, beats and hits, so cuts and words can land on them.

Check what you made, don't guess: `daichi video show <edit>` lists every clip with its times and says where
the picture is black; `daichi video look <edit> [--at 1,4.5] [--count 6]` draws the edit as it will export and
prints the stills to open and look at (captions readable? the right moment? nothing cut off for the shape?).
Look again after changes that matter.

`daichi video export <edit> [--to tiktok,…]` makes the MP4 (its own size, or one per place) into the edit's
exports, the same as the editor's Export button, waits for it and says which of the place's checks failed.
`look` and `export` are drawn by Daichi's window, so it must be open.

## Playable ads

A playable is a small copy of a slice of the game (a level, its actors, its sounds) that plays inside an ad.
It is a copy: the real game is never changed. It lives in `.daichi/studio/<id>/`:

- `src/index.html` and what it loads: the copy you make. Import pictures and sounds from code (or name them in
  the page) so they are packed inside the file; nothing may load from the internet.
- `playable.json`: its steps (intro, play, moment, end card) with their settings, the `things` the user can
  pick in the live view and their `knobs`, whole-ad `knobs`, `networks`, `store` links, and `from` (what it was
  copied from, like `scene:coin-run`). The user changes these in Studio's playable editor.
- The code reads settings from `window.daichiPlayable`: `knob(id, fallback)`, `thing(thing, id, fallback)`,
  `stepNow()`, `goto(step)`, `on(fn)` (settings changed live), `pick(thing)` (when the player taps a thing),
  `install()` for the install button (each network's own call is put in when packed), `end()`, and
  `ready(fn)` to start once the network says the ad may play.
- `daichi playable new --name "…"`, `daichi playable show <id>`, `daichi playable networks` (each network's file
  rules and where they come from), and `daichi playable pack <id>`: one file per network in `out/`, its size
  measured by pictures, sound and code, and checked against the network's rules.

## Made from the Studio home

The user asks for things from Studio's home ("15s TikTok ad from the boss fight, 4 hooks, EN + ES"). Make each
in its own Studio folder: video edits for videos, `daichi pic new <format>` for pictures (versions and
languages are layer versions and `langs` in the design), `daichi playable new` for playables.

## Making pictures (store images, ads, key art…)

Use the first option below that works for each picture, including store screenshots with captions.

1. **Image generation.** Follow your brief and `daichi-art`. When you are both agents, generate the finished
   picture directly in this session. Otherwise send the request to the art agent. In either case use shots of
   the real game as references, specify the size and show only features the game has.
2. **Image service.** If the art agent can't run, use `daichi gen image` with a shot as `--image` (it works when
   Settings has a picture service with its key).
3. **By hand.** Only if neither works: lay it out yourself from the shots, text and shapes.

If a way says it is not set up or fails to start, move to the next one. Tell the user which way you used, and
why if you needed a fallback.

Shots of the game come from playing it any way you're good at (`?daichi=game&scenario=<id>` starts it at a
Scenario; `daichi scenario list` names them), or `daichi show device:<id>` for a real phone. Use the moments that sell the game best.

Then put what came back into the Studio work: `daichi pic new <format>` (more screens with `--into <work>`),
`add-picture` for each result, and check it with `daichi pic save`. When it's ready, ask the user if they want
to change anything.

### Splitting a picture into layers

When a picture needs layers (so the user can move things around), split it into a **few big, meaningful
layers**: for example background, main character, other characters, effects, logo or text. Don't cut it into
tiny pieces. Same order as above:

1. **Image generation.** Use the picture as an edit target and make each layer a separate transparent PNG.
2. **Image service:** ask for each layer on one flat colour that is nowhere in the art (bright green `#00FF00`
   or magenta `#FF00FF`), then remove that colour so the layer is see-through. Ask for the background with
   nothing on it.
3. **By hand:** cut the parts out yourself and fill what's left behind in the background.

Add each layer with `add-picture`, lined up where it was in the picture.

## Generated video and pictures

Generated footage comes from `daichi gen video "<prompt>" --seconds 5 --image <first frame> --opt
resolution=720p --opt ratio=9:16 --out .daichi/studio/<work folder>/<name>`, with the service and model picked in Settings;
Daichi holds the key and adds the cost to your session. Pictures from words work the same way (`daichi gen image`).
When that job is set to Agent in Settings, `daichi gen` says so instead: for pictures that means the art agent
(Making pictures); for video and sound, make it with your own tools and save it where it says. A capture of the game works as the first frame so the clip shows the real game. A video costs real
money.

## Renders

Stores reject pages and ads that show features the game doesn't have, so every picture is built from the
game's own shots and art (plus what the user provides), and shows only what the game really has. Renders stay local; the user uploads them.
