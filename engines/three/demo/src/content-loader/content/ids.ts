// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/** Edit distance, for "did you mean". */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = cur;
  }
  return prev[b.length] ?? 0;
}

/** The id closest to `id`, when one is close enough to be a typo. */
function closest(id: string, ids: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestD = Math.max(2, Math.floor(id.length / 3)) + 1;
  for (const c of ids) {
    const d = distance(id.toLowerCase(), c.toLowerCase());
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

/** `; did you mean "hero"?` for a missed id (`heor`), or nothing when none is close. */
export function didYouMean(id: string, ids: Iterable<string>): string {
  const c = closest(id, ids);
  return c ? `; did you mean "${c}"?` : "";
}
