# jump

Purpose: take-off. The game lifts her off the ground the moment jump is pressed, so the move starts already
leaving the ground (no crouch on the ground, which used to play while she was in the air). It ends on the tuck
and holds it; `fall` takes over once she passes the top.

- fps 30 · length 10 (0.33 s) · action, not looping, ends on the held tuck (no landing in this move)
- Reference: library humanoid `jump` (anticipation 6, up 10 snap, extreme 17); compressed since the game owns air time.
- Feet pinned through the crouch; from the launch on they are free and placed by goals in the root's frame
  (art px, y up from the ground spot), so the knees fold by IK.
- Far hand stays on the shaft (`hand.l` goal in `weapon.r`).

## Keys

| frame | pose | what | spacing in |
|---|---|---|---|
| 0 | rest | | |
| 2 | stretch | hip y +120, lean back +2°; feet leave the ground (foot.l to (180,150), foot.r to (-250,130)), toes pointed; fork up; hair and coat dragged down | snap |
| 6 | tuck | hip y +200, lean -6°; knees up (foot.l to (120,450), foot.r to (-110,420)); hair and coat float up | smooth |
| 8 | settle | chains ease | smooth |
| 10 | hold | the tuck the game holds while rising | smooth |

- Offsets: neck/head 1, hat 2, shoulder.r 1, fork 2, hair1/coat1 1; `daichi anim lag --delay 2` writes the rest.

## Beats

- 0 `launch`
