# run

Purpose: her move-around loop, a driving side-view run toward screen-right with the fork carried in both hands
(the game mirrors her for left).

- fps 30 · length 20 (0.67 s) · loop (frame 20 = frame 0)
- Reference: library humanoid `run` (contacts 0/10, downs 5/15) and craft.md run 0.67 s.
- Legs are keyed as absolute angles (thigh angle from vertical, knee flex) and turned into joint keys; feet are
  unpinned. Each stance sole sits on the ground line (canvas y 1228) by solving the hip height. The planted foot
  travels back ~250 art px per step (in-place run). The swing foot sweeps back into each contact.
- The far hand stays on the shaft all move (`hand.l` goal in `weapon.r`).

## Keys (far leg = `.l`, front in the picture; near leg = `.r`)

| frame | pose | legs (thigh° from vertical / knee flex°) | body | spacing in |
|---|---|---|---|---|
| 0 | contact, far | far +26 / 10 (flat), near -32 / 75 trailing | hip lean -6°, chest -3°, head +3°, hair and coat drag back | linear |
| 3 | down | far +8 / 55 (absorbs), near -6 / 105 (tucked, passing) | hip ~-10 (lowest), lean -8°, hat lifts +3° | smooth |
| 5 | push-off | far -24 / 6, near +30 / 100 (knee drives) | hip up | snap |
| 7 | flight | far -34 / 62 kicks back, near +40…58 reaches | hip +43 (highest), chains lift | smooth |
| 10 | contact, near | mirror of 0 | | linear |
| 13 | down | mirror of 3 | | smooth |
| 15 | push-off | mirror of 5 | | snap |
| 17 | flight | mirror of 7 | | smooth |
| 20 | = 0 | | | linear |

- Arms: the fork bobs with the stride (shoulder.r ±6°, fork against it), 1–2 frames late.
- Offsets: neck/head 1, hat 2, arms 1, fork 2, hair1/coat1 2; `daichi anim lag --delay 2` writes hair2–3 and coat2–3.

## Beats

- 0 `step` (far foot), 10 `step` (near foot)

## Coat wind (2026-12-13)
- The coat has four bone chains off `coat1`: lower tail `coat2-4`, upper tail `coatu1-3`, back hem `coath1-2`,
  front edge `coatr1-2`. The `blow:coat` layer streams them back (-7° per joint, negative lifts) with a wave
  that travels down each chain once per step (10 f, ~1.7 f later per joint) plus a faster flutter (5 f).
  The hem and front edge move less (0.8 and 0.4) so the coat stays attached at the legs.
- Hair: chains `hair2-3` (low), `hairu1-2` (top lock), `hairm1-3` (middle lock), `hairl1-2` (under lock) off
  `hair1`. `blow:hair` streams them back hard with the same 10 f step wave, 1.4× the idle strength.
