# die

Purpose: her knockout on the last heart. A backward KO that reads at a glance in side view: hit, stagger,
sit down hard, fall flat on her back, a small bounce, then lie still. The game holds the last frame and shows
Run Over after it.

- fps 30 · length 40 (1.33 s) · reaction, ends lying down (no return to rest)
- Reference: stagger 0-0.35 s, knees buckle ~0.5 s, down ~1.0 s, small settle, and the
  library humanoid `die` (contact 3 snap, down 20 snap, overshoot 23). Hers falls backward instead of forward:
  a forward fall read as a dive from her 3/4 view.
- The game knocks her back about 260 px/s away from the hit and turns her to face it, so she falls away from it.

## Keys

| frame | pose | what | spacing in |
|---|---|---|---|
| 0 | rest | | |
| 2 | HIT | head snaps back +22°, chest +14°, hip back x -30; face swaps to `ko` (eyes shut); far hand lets go (grip off) | snap |
| 7 | stagger | hip x -80, y -50, lean back +18°; front foot lifts and steps back; fork flung up (+30°) | smooth |
| 12 | sit | knees buckle: hip x -150, y -300, +24°; feet slide forward; head drops forward -14°; coat flares back on the ground | snap |
| 15 | sway | sits, leaning back +34° | smooth |
| 20 | DOWN | falls flat: hip +86°, y -180; arm thrown back over her head (-90°), fork lies along the ground; knees up; hat tips off (+30°, x -30) | linear |
| 23 | bounce | hip +80°, legs kick up, head lifts | smooth |
| 29 | settle | hip +88°, legs drop, arm limp, hat comes to rest | smooth |
| 40 | hold | still | smooth |

- Coat and hair chains are turned up (+45° / +30°) when she lies so they spread on the ground, not through it.

## Beats

- 2 `hurt` · 12 `sit` · 20 `fall` (the game plays the `hero-thud` moment: dust, ground ring, pebbles, shake)
