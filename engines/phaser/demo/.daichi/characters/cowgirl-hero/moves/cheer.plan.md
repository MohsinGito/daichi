# cheer

Purpose: a short victory pose for wave clear: a little hop, the fork twirled up and held high, a fist pump, the hat
popping up off her head, then back to the ready stance.

- fps 30 · length 30 (1.0 s) · action (starts and ends on rest)
- Reference: library humanoid `emote` (anticipation 6, extreme 11 snap, breakdowns, settle 38), shortened to 1 s.
- The fork goes up on the near (left, behind-the-head) side so it never crosses her face; it twirls through the
  bottom on the way up and again on the way down (a flourish). The far hand lets go for a fist pump (`hand.l` goal
  in the chest's frame) and regrips the shaft at the end.

## Keys

| frame | pose | what | spacing in |
|---|---|---|---|
| 0 | rest | | |
| 5 | anticipation | hip y -50, lean -6°, chest -6°; fork drawn low (shoulder.r -14) | smooth |
| 9 | up (snap) | hop: hip y +70, feet free (+50 art px); near arm overhead-back (shoulder.r -140, elbow -20), fork raised at 100° (tines up, a touch back); far fist up by her face; hat pops up +30 px and tips +14°; head +8°; chains dragged down | snap |
| 11 | peak | hip y +80, shoulder.r -146, hat +40 px / +18° | smooth |
| 15 | land | feet pinned at rest, hip y -24 (lands), chains float up | smooth |
| 18 | pump | fork pumped up (shoulder.r -146), hat +34 px | snap |
| 20 | hold | settles (shoulder.r -140) | smooth |
| 25 | breakdown | arm coming down (shoulder.r -70, fork -67°), fist drops toward the shaft, hat settling | smooth |
| 30 | rest | far hand back on the shaft | smooth |

- Offsets: neck/head 1, hat 3, shoulder.r 1, fork 2, hair1/coat1 1; `daichi anim lag --delay 2` writes the rest.

## Beats

- none (the game plays its own fanfare on wave clear)

## Far hand (2026-12-13)
- The `grip` follow (far fist stuck to the fork) is keyed off at 6 as the hand lets go and back on at 29 once
  the fork is home; the last pose moved to 27 with a hold to 30 so the fork (2-frame offset) lands in time.
- The fist pump stays close to her chest (wrist at 200,-60 in chest): the far arm is drawn foreshortened,
  so a straight arm opens a gap at the elbow.
