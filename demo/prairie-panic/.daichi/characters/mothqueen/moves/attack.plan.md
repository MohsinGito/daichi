# attack: wing slash and leg rake

Purpose: her basic attack. She rears back, then lunges forward slamming all four wings down while the six legs rake forward.

- 30 fps, 36 frames (1.20 s), action (starts and ends at rest).
- Timing: (1.27 s; wind-up 0-14, strike 16-17, recover to 38; tail and wings turn 100-150°).
- Lag delay 2 f (wings 0.15, abdomen 0.2, antennae/legs/tufts 0.35). Offsets as idle.

| frame | spacing | what happens |
|---|---|---|
| 0 | smooth | rest |
| 9 | smooth | anticipation: hip back 40 px and up 22, nose up +14°; chest +6°, head +18°; wings raised (near front -42°, near back -28°); abdomen curls +16°; legs pulled up +14°; antennae back -10°/-8° |
| 12 | smooth | hold-tighten: hip -46 / +26, +16°; wings -48°/-32° |
| 14 | snap | strike: hip +80 px forward, -18 px, nose down -20°; chest -8°, head -16°; wings slam +50°/+36°; legs rake +42°; abdomen -14°; antennae +22°/+16° |
| 17 | smooth | overshoot: hip +92, -24, -24°; wings +58°/+42°; legs +48°; abdomen -18° |
| 22 | smooth | hold-off: hip +82, -18°, wings +40°/+28° |
| 36 | smooth | ease back to rest |

Beats: 14 `signal: hit`, 14 `fx: wing_slash`.
Trails: ribbon tails and antennae whip 2-6 f after the strike and settle by ~30.
