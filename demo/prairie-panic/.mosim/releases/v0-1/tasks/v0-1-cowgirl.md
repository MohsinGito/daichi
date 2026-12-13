---
id: v0-1-cowgirl
title: Cowgirl runs, jumps, dodges and swings
kind: feature
feature: cowgirl
status: done
order: 1
touches: [character:cowgirl-hero, config:hero]
from: [g-cowgirl]
directions: [animation]
---
## Why
The fight starts with her. She has to feel quick and easy to steer.

## Checklist
- [x] [animation] Cowgirl moves: idle, run, jump, fall, dodge, attack, air attack, hit, die, cheer on `character:cowgirl-hero`
- [x] She runs, jumps and dodges with the knobs in Configs · done when: `config:hero` lists run speed, jump height and dodge distance
- [x] The pitchfork swing connects in front of her · done when: Scenario `hits` plays
- [x] A jump into an air attack lands on a critter · done when: Scenario `air-attack` plays

## Notes
