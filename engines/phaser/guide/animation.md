The player comes with the content loader (`daichi content add`, or `daichi content update` for
an older copy): `import { characters } from "<loader>/characters"`, `await characters.load(["<id>"])`, then
`characters.add(scene, "<id>", x, y)` gives a container with `play(name, { loop, mix })`, `queue(name)`, `wear(outfits)` (several at once: a hat from one, a coat from another; a later one covers an earlier one);
`signal` beats arrive on the scene as `daichi:signal` (with the beat's `data`). It needs Phaser 4.
