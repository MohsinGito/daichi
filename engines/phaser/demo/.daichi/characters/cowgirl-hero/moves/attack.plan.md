# attack

Purpose: her basic pitchfork strike, a snappy two-handed thrust toward screen-right at waist height (where the
arena's critters are). The game applies damage on the `hit` beat, so the impact is early.

- fps 30 · length 16 (0.53 s) · action (starts and ends on the rest pose)
- Reference: library humanoid `slash` (anticipation 6, contact 9 snap, overshoot 10); compressed for a quick game
  attack. craft.md's skill median (1.33 s) is far longer.
- Feet stay pinned; the lunge is a hip shift small enough that the back leg reaches. Knees sit at the art's
  knees and the thigh pictures bend over thigh+knee, so the legs curve at the knee when the hip drops.
- Both hands stay on the shaft: the far hand's goal lives in the fork's frame, exactly on the shaft line
  (wrist 50 px under it), and slides from its rest grip (402 px along) to about 245 px during the thrust so
  the far arm can reach. The `grip` follow turns the far fist with the fork, so it wraps the shaft at any angle.

## Keys

| frame | pose | what | spacing in |
|---|---|---|---|
| 0 | rest | | |
| 3 | wind-up | hip x -34, y -22, lean back +6°, chest +7°; near arm draws back (shoulder.r -22, elbow -12), tines lift (+12°); hair and coat lift | smooth |
| 5 | smear | body coming through (hip x +10), fork tipping level (-25°) | snap |
| 6 | IMPACT | lunge hip x +40, y -50, lean -10°, chest -8°; arms drive forward (shoulder.r +30, elbow +25), fork level (-66°: about -5° from horizontal), tines ~(1450, 800) art px; head +6°; hair and coat whip back | snap |
| 8 | overshoot | reach a little further (hip x +46, y -56, shoulder +36, fork -72°) | smooth |
| 11 | hold | eases back to the impact pose | hold |
| 16 | rest | | smooth |

- Offsets: neck/head 1, hat 2, hair1/coat1 1; `daichi anim lag --delay 2` writes the rest of the chains.

## Beats

- 6 `hit`
