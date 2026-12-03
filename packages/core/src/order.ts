/**
 * Fractional string ordering (base-62). Produces a key that sorts strictly
 * between `before` and `after` so concurrent inserts converge without
 * renumbering siblings.
 */
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const MID = DIGITS[Math.floor(DIGITS.length / 2)];

export function orderBetween(before?: string, after?: string): string {
  if (!before && !after) return MID;
  if (!before) {
    // Insert at the head: pick a key smaller than `after`.
    const target = after!;
    let out = '';
    for (let i = 0; i < target.length; i++) {
      const idx = DIGITS.indexOf(target[i]);
      if (idx > 0) return out + DIGITS[Math.floor(idx / 2)];
      out += DIGITS[0];
    }
    return out + DIGITS[Math.floor(DIGITS.length / 2)];
  }
  if (!after) {
    // Append after `before`.
    return before + MID;
  }
  let i = 0;
  while (i < before.length && i < after.length && before[i] === after[i]) i++;
  const prefix = before.slice(0, i);
  const b = i < before.length ? DIGITS.indexOf(before[i]) : -1;
  const a = i < after.length ? DIGITS.indexOf(after[i]) : DIGITS.length;
  if (a - b > 1) {
    return prefix + DIGITS[Math.floor((b + a) / 2)];
  }
  // Consecutive digits: extend the lower bound.
  return prefix + (b >= 0 ? DIGITS[b] : '') + MID;
}

export function sortByOrder<T extends { order: string }>(items: T[]): T[] {
  return [...items].sort((x, y) => (x.order < y.order ? -1 : x.order > y.order ? 1 : 0));
}

/** Deterministic key for position `index` (used when a document has no order keys). */
export function orderForIndex(index: number): string {
  return index.toString(36).padStart(4, '0') + 'V';
}

/** Sort helper that keeps stable order for equal keys. */
export function compareOrder(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
