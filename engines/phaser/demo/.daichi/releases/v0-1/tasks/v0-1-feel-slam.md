---
id: v0-1-feel-slam
title: Boss slam feel
kind: feature
feature: feel
status: building
order: 6
after: [v0-1-boss, v0-1-feel-hit]
touches: [moment:boss-slam, moment:boss-rage]
from: [g-slam]
directions: [feel, vfx]
recipes: [feel/boss-slam]
---
## Why
The slam is the showpiece. It gets its own build, next to the hit.

## Checklist
- [x] [feel] Slam: freeze, violet flash, big shake, zoom · done when: a Show card of `moment:boss-slam` is on the board
- [x] [feel] Eclipse blast and two ground waves · done when: Scenario `boss-full.slam` plays
- [x] [feel] Gold streaks and moth scales · done when: `recipe:feel/boss-slam` steps are all in the file
- [ ] [feel] Rage: she turns angry at low health · done when: Scenario `boss-low` plays
- [ ] The user reviews the slam next to the hit · done when: `scenario:boss-full.slam` is marked This is it

## Notes
