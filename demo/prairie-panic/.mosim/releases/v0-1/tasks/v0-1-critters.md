---
id: v0-1-critters
title: Truffle Boarlets, Moss Pangolins and waves
kind: feature
feature: critters
status: done
order: 2
after: [v0-1-cowgirl]
touches: [actor:boarlet, actor:pangolin, config:waves, config:enemies]
from: [g-critters]
directions: [animation]
---
## Why
The waves are the fight. They need two kinds of critter so each wave feels new.

## Checklist
- [x] [animation] Boarlet moves: idle, run, hit on `character:boarlet`
- [x] [animation] Pangolin moves: idle, run, attack, hit on `character:pangolin`
- [x] Waves grow by wave size and extra per wave · done when: `config:waves` lists them
- [x] Pangolins join from wave 2 · done when: Scenario `wave-3` plays
- [x] A wave clears with a banner and coins · done when: Scenario `wave-clear` plays

## Notes
