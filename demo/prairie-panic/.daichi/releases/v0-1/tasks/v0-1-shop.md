---
id: v0-1-shop
title: Coins and the General Store
kind: feature
feature: shop
status: done
order: 3
after: [v0-1-critters]
touches: [ui:shop, ui:hud, config:shop, actor:coin]
from: [g-shop]
directions: [ui]
---
## Why
Coins and two upgrades make each wave matter and give the player a choice.

## Checklist
- [x] Critters drop coins and they fly to the Cowgirl · done when: Scenario `hits.coin-pickup` plays
- [x] [ui] Shop screen: Sharp Fork, Tough Boots, wallet · done when: `ui:shop` renders `default`, `rich`, `broke`, `long`
- [x] [ui] HUD: hearts and coins · done when: `ui:hud` renders
- [x] Buying an upgrade changes her · done when: Scenario `shop-1000` plays

## Notes
