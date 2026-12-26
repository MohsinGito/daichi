---
id: v0-1-boss
title: The Eclipse Moth Queen
kind: feature
feature: boss
status: done
order: 4
after: [v0-1-critters]
touches: [actor:mothqueen, actor:shockwave, config:boss]
from: [g-boss]
directions: [animation]
---
## Why
The boss ends the run: a big fight with her own moves.

## Checklist
- [x] [animation] Moth Queen moves: idle, run, attack, skill, hit on `character:mothqueen`
- [x] She arrives on the boss wave and slams on a timer · done when: Scenario `boss-full` plays
- [x] She gets angry at low health · done when: Scenario `boss-low` plays
- [x] The Cowgirl can fall: Run Over · done when: Scenario `hero-death` plays

## Notes
