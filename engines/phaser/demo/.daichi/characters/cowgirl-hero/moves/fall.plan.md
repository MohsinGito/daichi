# fall

Purpose: the way down. The game plays it once she passes the top of her jump (falling speed > 0) and switches
to idle or run on landing, so it ends on a held pose.

- fps 30 · length 10 (0.33 s) · action, from the jump's tuck to legs reaching for the ground
- Feet free, placed by goals in the root's frame; the far hand stays on the shaft.

## Keys

| frame | pose | what | spacing in |
|---|---|---|---|
| 0 | tuck | the jump's held pose | |
| 6 | reach | hip drops from y 202 to 140; feet reach down (front (190,160), back (-260,180)), toes pointing; fork lifts a little (+14°) for balance; hair and coat float up (+14°/+16°) | smooth |
| 10 | hold | the pose held until she lands | smooth |
