---
id: v0-1-feel-hit
title: Hit and crit feel
kind: feature
feature: feel
status: review
order: 5
after: [v0-1-cowgirl]
touches: [moment:hit, moment:crit, moment:enemy-defeat, moment:coin-pickup]
from: [g-feel]
directions: [feel, vfx]
recipes: [feel/hit]
---
## Why
A hit is the thing the player does most. It has to feel good every time.

## Checklist
- [x] [feel] Hit: freeze, glow, burst, sparks, squash, shake, damage number · done when: a Show card of `moment:hit` is on the board
- [x] [feel] Crit: the same moment turned up · done when: a Show card of `moment:crit` is on the board
- [x] [feel] Critter pops and coins fly in · done when: Scenario `hits.enemy-defeat` plays
- [ ] The user reviews hit and crit side by side · done when: `scenario:hits.hit` and `scenario:hits.crit` are marked This is it

## Notes
