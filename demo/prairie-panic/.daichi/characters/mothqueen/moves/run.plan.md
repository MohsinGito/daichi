# run: fly forward

Purpose: chasing flight. Pitched nose-down, one hard wing beat per loop that surges her forward and up.

- 30 fps, 18 frames (0.60 s), loop.
- Timing: (0.53 s, 16 f; wings turn 63-95°, keys at 0 4 8/9 12 16; body bobs ~35 px).
- Lag delay 2 f (wings 0.15, abdomen 0.2, antennae/legs/tufts 0.35). Same offsets as idle.

| frame | spacing | what happens |
|---|---|---|
| 0 | smooth | top of the beat: near front wing -38°, near back -24° (far mirrored); hip -10 px, x -4, pitched -20°; head +14° to keep the eyes level; chest +4°; abdomen -10° (streamed back); legs -18° swept back, fanned; antennae +16°/+8° (swept back); tufts -6° |
| 6 | snap | fast downstroke: near front +50°, near back +24°; chest -4° |
| 8 | smooth | bottom of the beat: wings +58°/+40°; hip +16 px up and +8 px forward (the surge), pitch -17°; abdomen -18°; legs -26°; antennae +22°/+14°; tufts +6° |
| 18 | smooth | slow recovery up to frame 0 (loop) |

Gaps: 0→6 eases into a snap (fast down), 8→18 a slow rise (≈2:1 down/up timing).
Trails: ribbon tails whip one beat behind and peak around frame 10-12.
Beats: none (footless flier).
