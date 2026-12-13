# skill: Eclipse Nova

Purpose: the big skill. She rises, spreads all four wings to full height and trembles while the eclipse power gathers, then slams the wings down with a burst, and a second pulse.

- 30 fps, 54 frames (1.80 s), action.
- Timing: (1.67 s; keys at 0 3 6 11 19 22 26 30 34 38 44 50; tail/wings turn 100-140°).
- Lag delay 2 f (wings 0.15, abdomen 0.2, antennae/legs/tufts 0.35). Offsets as idle.

| frame | spacing | what happens |
|---|---|---|
| 0 | smooth | rest |
| 5 | smooth | dip: hip -14 px, -4°; wings +12°/+8°; head -6°; legs +6° |
| 16 | smooth | rise and spread: hip +70 px up, -20 x, nose up +12°; chest +8°, head +22° (looks up); wings fully up -55°/-40°; abdomen curls +22°; legs +18°; antennae flare back -16°/-14° |
| 19, 21, 23 | linear | tremble: hip and wings jitter ±3-5° / ±3 px while the power gathers |
| 26 | snap | Nova: wings slam +60°/+46°; hip +50 forward, +10, nose -18°; head -18°; abdomen -20°; legs -30° flung back; antennae +26°/+20° |
| 29 | smooth | overshoot: wings +66°/+52°; hip +58, 0, -22° |
| 32 | snap | recoil: wings +30°/+20°, hip +46/+22, -10° |
| 35 | snap | second pulse: wings +56°/+42°, hip +54/+8, -18° |
| 42 | smooth | settle: wings +20°/+12°, hip +24/+6, -6° |
| 54 | smooth | rest |

Colours: head tint warm gold #ffe9a8 from 14 to 26 (eyes and crest charged), back to white at 26.
Beats: 16 `fx: eclipse_charge`, 26 `fx: eclipse_burst` + `signal: hit`, 35 `signal: hit`.
