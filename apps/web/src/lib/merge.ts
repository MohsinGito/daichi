/**
 * Two sets of changes to one JSON file, put together: what `mine` changed since `base` and what
 * `theirs` changed since `base` both stay. Where both changed the same thing, `mine` wins. Used
 * when a file an editor holds unsaved edits to is written by someone else (an agent).
 *
 * Objects merge key by key. Lists whose items each have their own `name` (or `id`) merge item by
 * item: added items stay, removed ones go, and an item added on one side sits after the same
 * neighbour it had there. Any other list is one value.
 */
export function merge3<T>(base: T, mine: T, theirs: T): T {
  if (same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  if (same(mine, theirs)) return theirs;
  if (isMap(base) && isMap(mine) && isMap(theirs)) {
    const out: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const v = merge3(base[k], mine[k], theirs[k]);
      if (v !== undefined) out[k] = v;
    }
    return out as T;
  }
  if (Array.isArray(base) && Array.isArray(mine) && Array.isArray(theirs)) {
    return (mergeList(base, mine, theirs) ?? mine) as T;
  }
  return mine;
}

/** Whether two JSON values hold the same (a key set to `undefined` is a missing key). */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => same(v, b[i]));
  }
  if (!isMap(a) || !isMap(b)) return false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!same(a[k], b[k])) return false;
  }
  return true;
}

function isMap(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** The items of a list by their own name, or `null` when some item has none or two share one. */
function named(list: unknown[]): Map<string, unknown> | null {
  const out = new Map<string, unknown>();
  for (const item of list) {
    const key = isMap(item) ? (item.name ?? item.id) : undefined;
    if (typeof key !== "string" || out.has(key)) return null;
    out.set(key, item);
  }
  return out;
}

function mergeList(base: unknown[], mine: unknown[], theirs: unknown[]): unknown[] | null {
  const b = named(base);
  const m = named(mine);
  const t = named(theirs);
  if (!b || !m || !t) return null;
  const items = new Map<string, unknown>();
  for (const key of new Set([...m.keys(), ...t.keys()])) {
    const item = merge3(b.get(key), m.get(key), t.get(key));
    if (item !== undefined) items.set(key, item);
  }
  // The order is theirs unless mine moved items around; the other side's own items go in after
  // the neighbour they follow there.
  const kept = (keys: Iterable<string>, among: Map<string, unknown>) =>
    [...keys].filter((k) => among.has(k));
  const moved = !same(kept(m.keys(), b), kept(b.keys(), m));
  const [lead, other] = moved ? [m, t] : [t, m];
  const order = kept(lead.keys(), items);
  let after = -1;
  for (const key of kept(other.keys(), items)) {
    const at = order.indexOf(key);
    if (at >= 0) {
      after = at;
    } else {
      after += 1;
      order.splice(after, 0, key);
    }
  }
  return order.map((k) => items.get(k));
}
