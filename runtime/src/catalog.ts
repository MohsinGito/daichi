/**
 * What this game sells and which ads it shows, from `catalog/monetization.json` anywhere in the
 * game's source. The file has the products; buying them is the game's own code with its store's or
 * ad network's kit.
 *
 * ```ts
 * import { catalog } from "./content-loader/catalog";
 * const pack = catalog.product("starter-pack");
 * const offer = catalog.offerFor({ on: "level.fail", level });
 * const ad = catalog.placement("double-coins");
 * ```
 */
import { Catalog } from "./core/catalog";
import { built, keepCurrent, warner } from "./core/dev";
import type { Json } from "./core/json";
import { obj } from "./core/json";

export type { OfferContext, Placement, Product } from "./core/catalog";

const files = import.meta.glob<Json>(
  [
    "/**/catalog/monetization.json",
    "!**/node_modules/**",
    "!**/dist/**",
    "!**/public/**",
    "!**/docs/**",
    "!**/.daichi/**",
  ],
  { eager: true, import: "default" },
);

export const catalog = new Catalog(() => obj(Object.values(files)[0]) ?? {}, warner("catalog"));

keepCurrent(files, () => catalog.reload());
built({ kind: "part", id: "catalog", object: catalog });
