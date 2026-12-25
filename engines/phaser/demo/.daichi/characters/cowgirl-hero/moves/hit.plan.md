# hit

Purpose: the flinch when something hits her from the right: knocked back, head snaps back, hat tips, then she
recovers to her ready stance.

- fps 30 · length 12 (0.40 s) · reaction (starts and ends on rest)
- Reference: library humanoid `hit` (contact 2 snap, extreme 5, settle 15) and craft.md hit 0.5–0.67 s; shortened
  to 12 frames so it doesn't block play.
- Feet stay pinned; the knock-back is a hip shift small enough that both legs reach. Far hand stays on the shaft.

## Keys

| frame | pose | what | spacing in |
|---|---|---|---|
| 0 | rest | | |
| 2 | contact | hip x -28, y -22, lean back +9°; chest +7°, neck +4°, head snaps back +12°; hat tips +6°; fork knocked up (shoulder.r -12, fork +14°); hair and coat thrown toward the hit (+8°, +5°) | snap |
| 4 | extreme | a little further (x -34, lean +11°, head +15°, hat +9°, fork +18°) | smooth |
| 8 | recover overshoot | slightly forward of rest (lean -3°, head -4°), chains swing back past rest | smooth |
| 12 | rest | | smooth |

- Offsets: neck 1, hat 2, shoulder.r 1, fork 2, hair1/coat1 1; `daichi anim lag --delay 2` writes the rest.

## Beats

- none (the game already knows when it hit her)
