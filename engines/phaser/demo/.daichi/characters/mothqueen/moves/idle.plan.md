# idle: hover

Purpose: the queen hangs in the air, breathing with one slow, heavy wing beat. Majestic, never still.

- 30 fps, 40 frames (1.33 s), loop.
- Timing: (1.33 s; wings turn ~95°, 4 keys per channel at 0 10/20 30 40).
- Height: 760 px. Rotations below are on the chain bases; `daichi anim lag` writes the rest of each chain
  (delay 3 f, wings overshoot 0.15, abdomen 0.2, antennae/legs/tufts 0.35).
- Offsets: back wings +2 f, far front wing +1, head +2, abdomen +3, antennae +2/+3, legs +2..+5, tufts +2/+3.

| frame | spacing | what happens |
|---|---|---|
| 0 | smooth | wings up (near front -20°, near back -12°, far wings mirrored ×0.9); hip 8 px low; chest +3°, head -3°; abdomen +4°; legs -4°; tufts -3°; antennae spread ±6° |
| 5 | smooth | hip sinks to its lowest (-12 px) as the wings finish rising |
| 16 | smooth | downstroke done: near front +22°, near back +14° (far wings mirrored); chest -3° |
| 22 | smooth | lift from the downstroke: hip +14 px, nose -2°; head +4°; abdomen -6°; legs +6° fanned; tufts +4°; antennae ±7° |
| 40 | smooth | back to frame 0 (loop) |

Trails: wing tips arrive 3 f after the root per joint; ribbon tails 6 joints deep swing about 2× the wing; abdomen sways 6 joints deep.
Beats: none.
