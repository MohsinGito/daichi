# dodge

Purpose: a quick low back-dash/duck away from danger on the right; the game moves her, the move sells the duck.

- fps 30 · length 12 (0.40 s) · action (starts and ends on rest)
- Reference: library humanoid `block` (contact 3 snap, hold, settle 15); shorter and lower for a dodge.
- Feet hop back: free at the push, then planted ~45–60 art px further back, and stepped back to their rest spots
  by the end (goals in the root's frame). Far hand stays on the shaft.
- The hip drops only ~95 px: lower and the coat's lining (it rides the hip) goes under the ground line.

## Keys

| frame | pose | what | spacing in |
|---|---|---|---|
| 0 | rest | | |
| 2 | push | hip x -30, y -40, lean back +6°; feet leave the ground (foot.l to (150,110), foot.r to (-300,100)) | smooth |
| 4 | duck extreme | hip x -70, y -96, lean back +18°, chest +8°, head tucks -12°; feet planted back (foot.l (125,75), foot.r (-330,75)); fork pulled upright in front of her (shoulder.r -15, fork +20); hair flicks forward, coat flares up (coat1 -19°), hat -6° | snap |
| 7 | hold low | eases (x -74, y -90, lean +15°) | smooth |
| 10 | recover | nearly up (x -18, y -20); feet step back toward rest; chains overshoot | smooth |
| 12 | rest | | smooth |

- Offsets: neck/head 1, hat 2, shoulder.r 1, fork 2, hair1/coat1 1; `daichi anim lag --delay 2` writes the rest.

## Beats

- none (the game starts its i-frames when it plays the move)
