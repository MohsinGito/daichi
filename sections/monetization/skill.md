---
name: daichi-monetization
description: Load when adding or changing products, ad placements, offer triggers or purchase flows.
---

# Monetization

What the game sells and which ads it shows is one file in its own source, and code asks for each by id, so the
user sees and changes prices, contents and caps in the Monetization tab. A game that keeps its shop on a
backend or in files of its own shows it with views instead (below).

<!-- loader -->
`daichi content add catalog` copies the small part that reads it into the game's content loader (the `daichi-content` skill).
<!-- end -->
<!-- no loader -->
Daichi has no part to copy in for this game's engine: write the file the same way and read it in one small module of the
game's own, named `catalog`, with the calls you need of those below.
<!-- end -->

## File

`catalog/monetization.json`, in a folder named `catalog` anywhere in the game's source: `products`, `placements`,
`triggers`, `rules`, and `extra` for game-specific needs (battle pass, VIP) with a schema in
`.daichi/sections/monetization/schema/`.

## Products

```json
{ "id": "gems_100", "name": "Pouch of Gems", "type": "consumable",
  "store": { "apple": "com.studio.game.gems100", "google": "gems_100" },
  "price": { "tier": 1, "usd": 0.99 }, "contents": [{ "item": "gems", "amount": 100 }],
  "screen": "shop" }
```

`limit` caps purchases (`{ "perPlayer": 1 }` for starter packs). Prices are store tiers; `usd` is for display and
previews.

## Placements

Ads: `{ id, type: rewarded | interstitial | banner, reward, cap: { perDay }, cooldown (s), screen }`.

## Triggers

When an offer shows: `{ id, offer, when, screen, priority, cap }`. `when` is an event name (`level.fail`) or an
object of conditions. `rules` holds global caps and first-buy logic.

## Code

```ts
import { catalog } from "./content-loader/catalog";   // keep the name: Daichi reads `catalog.product("id")` calls
catalog.product("gems_100")                           // price, contents, store ids
catalog.placement("double-coins")                     // an ad and its reward
catalog.offerFor({ on: "level.fail", level })         // the offer to show now, if any
```

Prices and contents live in the file; buying is the game's own code with its store's or ad network's kit. A product
code asks for that isn't in the file is reported as missing.

## Extra views

Game-specific fields go under `extra`, with a schema per key in
`.daichi/sections/monetization/schema/<key>.schema.json` (`extra.schema.json` for the whole object); Daichi edits
them as forms. Revenue or A/B views go in `.daichi/sections/monetization/views/` (view specs: see the `daichi-liveops` skill).

## The tab

The Overview shows the catalog at a glance and, when `.daichi/adapters/monetization.ts` exports `overview()`,
the headline numbers it returns: `[{ label, value, format?: "int" | "money" | "percent", hint? }]` (measured
values only). Views (`.daichi/sections/monetization/views/<id>.json`) show as tabs beside it in Daichi's look; for a game
without the catalog file they are how this tab shows its purchases and ads. A page you design (`views/<id>.html`,
see the `daichi-liveops` skill, Pages) is for when the user asks for one.
