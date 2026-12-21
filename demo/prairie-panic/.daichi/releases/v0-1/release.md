---
id: v0-1
version: "0.1"
name: Prototype
phase: Prototype
kind: client
status: building
---
## Goal
A short, fun fight: the Cowgirl clears waves of critters, shops between them, and beats the Eclipse Moth Queen.

## Exit lines
- [ ] A whole run plays from wave 1 to the boss and back to the start · done when: Scenarios `first-wave`, `wave-3`, `boss-full` play
- [ ] Every hit feels good · done when: `scenario:hits.hit` and `scenario:hits.crit` look right next to each other
- [ ] The boss slam is the biggest moment in the game · done when: `scenario:boss-full.slam` is reviewed

## Features
### cowgirl · The Cowgirl
why: Running, jumping, dodging and swinging the pitchfork has to feel good first.
board: g-cowgirl

### critters · Critters and waves
why: Truffle Boarlets and Moss Pangolins arrive in bigger waves, and each wave is a little harder.
board: g-critters

### shop · Coins and the shop
why: Coins give each wave a reason, and two upgrades make the next one different.
board: g-shop

### boss · The Eclipse Moth Queen
why: A boss on wave 4 gives the run an ending.
board: g-boss

### feel · Hit and boss feel
why: Hits, crits and the boss slam are what make the fight fun to watch.
board: g-feel, g-slam

## Notes
Prototype only: one arena, one boss, two upgrades. More comes in the next release.
