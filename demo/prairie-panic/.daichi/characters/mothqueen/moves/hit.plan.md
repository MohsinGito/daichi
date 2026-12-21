# hit: struck

Purpose: takes a heavy blow. Knocked back and up, wings flung up, head whips, eyes squeezed shut, then rebounds.

- 30 fps, 15 frames (0.50 s), reaction.
- Timing: (0.50 s; keys at 0 2 6 10 13/15; wings/tail turn 100-150°).
- Lag delay 2 f, antennae/legs/tufts overshoot 0.35 (wings 0.15, abdomen 0.2). Offsets as idle.

| frame | spacing | what happens |
|---|---|---|
| 0 | smooth | rest |
| 2 | snap | contact: hip -40 px back, +12 up, nose up +16°; chest +6°, head +16°; wings flung up -30°/-20°; abdomen +14°; legs +22°; antennae -14°/-12°; tufts -8° |
| 4 | smooth | extreme: hip -46, +14, +18°; head +20° |
| 8 | smooth | rebound past rest: hip -12, -4, -4°; wings +12°/+8°; head -4°; legs -6° |
| 15 | smooth | rest |

Picture swap: head look `hurt` (eyes shut) from 1 to 10, back to `head_look` at 10.
Colours: body, head and wings tinted red #ff9a9a at 1, back to white by 5.
