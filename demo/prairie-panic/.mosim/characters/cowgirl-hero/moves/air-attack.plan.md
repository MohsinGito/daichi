# air-attack

Purpose: her attack while jumping, a quick down-forward stab at critters below. Played instead of `attack`
when she presses attack in the air; damage lands on the `hit` beat, where the game also plays the slash.

- fps 30 · length 13 (0.43 s) · action, starts and ends on the jump's tuck (she's still in the air)
- Reference: our ground `attack` (impact on 6 of 16) compressed: a 2-frame wind-up, impact on 4.
- Legs stay tucked as in `jump`; the far hand slides down the shaft (380 → 200 px along) so both hands stay on it.
- If she lands after the hit, the game ends the move at touchdown so her feet take over.

## Keys

| frame | pose | what | spacing in |
|---|---|---|---|
| 0 | tuck | the jump's held pose | |
| 2 | wind-up | lean back +10°, fork raised back (+24°), head up +10° | smooth |
| 4 | IMPACT | lean -5°, arms drive forward (shoulder +14°, elbow +10°), fork stabs down-forward (-68°, about 45° below level); head stays up so the hat clears her face | snap |
| 6 | overshoot | a little further (-74°) | smooth |
| 9 | hold | back to the impact pose | hold |
| 13 | tuck | | smooth |

## Beats

- 4 `hit`
