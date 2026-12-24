/**
 * What the game sells and which ads it shows (`catalog/monetization.json`): `catalog.product(id)`,
 * `catalog.placement(id)`, `catalog.offerFor(context)`.
 */
import type { JsonObject } from "../../content/json";
import { num, obj, str } from "../../content/json";

export interface Product extends JsonObject {
  id: string;
}

export interface Placement extends JsonObject {
  id: string;
}

function byId(list: unknown): Map<string, JsonObject> {
  const out = new Map<string, JsonObject>();
  if (Array.isArray(list)) {
    for (const item of list) {
      const o = obj(item);
      const id = str(o?.id);
      if (o && id) out.set(id, o);
    }
  } else {
    for (const [id, item] of Object.entries(obj(list) ?? {})) {
      const o = obj(item);
      if (o && !id.startsWith("$")) out.set(id, { id, ...o });
    }
  }
  return out;
}

export interface OfferContext {
  /** The screen or moment asking (`shop`, `level.fail`). */
  on?: string;
  /** Anything the trigger conditions read (`level`, `gems`, `payer`). */
  [key: string]: unknown;
}

export class Catalog {
  private products: Map<string, JsonObject>;
  private placements: Map<string, JsonObject>;
  private triggers: JsonObject[];

  constructor(
    private readonly data: () => JsonObject,
    private readonly warn: (message: string) => void = () => {},
  ) {
    this.products = new Map();
    this.placements = new Map();
    this.triggers = [];
    this.reload();
  }

  /** Re-reads the catalog after a hot reload. */
  reload(): void {
    const d = this.data();
    this.products = byId(d.products);
    this.placements = byId(d.placements);
    const triggers = Array.isArray(d.triggers) ? d.triggers : [];
    this.triggers = triggers
      .map(obj)
      .filter((t) => t !== undefined)
      .sort((a, b) => (num(b.priority) ?? 0) - (num(a.priority) ?? 0));
  }

  /** The product with this id, or undefined (warns in dev: a missing ref). */
  product(id: string): Product | undefined {
    const p = this.products.get(id);
    if (!p) this.warn(`catalog has no product "${id}"`);
    return p as Product | undefined;
  }

  placement(id: string): Placement | undefined {
    const p = this.placements.get(id);
    if (!p) this.warn(`catalog has no ad placement "${id}"`);
    return p as Placement | undefined;
  }

  allProducts(): Product[] {
    return [...this.products.values()] as Product[];
  }

  /**
   * The product of the trigger that holds now, the highest `priority` first. `when` is an event's
   * name, or conditions that all hold: `{ key: value }` (equal) or `{ key: { min, max } }`. `screen`
   * is the screen that asks.
   */
  offerFor(context: OfferContext): Product | undefined {
    for (const t of this.triggers) {
      const asks = [str(t.when), str(t.screen)].filter(Boolean);
      if (asks.length > 0 && context.on && !asks.includes(context.on)) continue;
      const when = obj(t.when) ?? {};
      const ok = Object.entries(when).every(([k, cond]) => {
        const v = context[k];
        const range = obj(cond);
        if (range && typeof v === "number") {
          const min = num(range.min);
          const max = num(range.max);
          return (min === undefined || v >= min) && (max === undefined || v <= max);
        }
        return v === cond;
      });
      const product = ok && this.products.get(str(t.offer) ?? "");
      if (product) return product as Product;
    }
    return undefined;
  }
}
