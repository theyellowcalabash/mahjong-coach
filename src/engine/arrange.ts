/** Splits a finished hand into the groups that make it a win, for display. */
import type { Counts, Tile } from './tiles.ts';
import { emptyCounts, isHonor, suitOf, toTiles } from './tiles.ts';
import { KNITTED, needsKnittedStraight, needsOrphans, needsPairs, needsUnconnected } from './needs.ts';

export type Shape = 'std' | 'pairs' | 'orphans' | 'unconnected' | 'knitted';
/** Four sets and a pair (or however many sets are left to find). Runs are tried first, as they are easier to read. */
function split(c: Counts, sets: number, pair: boolean): Tile[][] | null {
  const t = c.findIndex((n) => n > 0);
  if (t < 0) return sets === 0 && !pair ? [] : null;
  const attempt = (g: Tile[], s: number, p: boolean) => {
    for (const x of g) c[x]--;
    const rest = split(c, s, p);
    for (const x of g) c[x]++;
    return rest && [g, ...rest];
  };
  if (sets > 0 && t < 27 && t % 9 < 7 && c[t + 1] && c[t + 2]) { const r = attempt([t, t + 1, t + 2], sets - 1, pair); if (r) return r; }
  if (sets > 0 && c[t] >= 3) { const r = attempt([t, t, t], sets - 1, pair); if (r) return r; }
  if (pair && c[t] >= 2) return attempt([t, t], sets, false);
  return null;
}
/** `asPairs` settles hands that are both seven pairs and four sets. */
export function arrange(hand: Counts, melds: number, asPairs = false): { shape: Shape; groups: Tile[][] } {
  const pairsLast = (g: Tile[][]) => [...g.filter((x) => x.length !== 2), ...g.filter((x) => x.length === 2)];
  if (!melds && needsPairs(hand) === 0) {
    const std = asPairs ? null : split(hand.slice(), 4, true);
    if (!std) { const ts = toTiles(hand); return { shape: 'pairs', groups: Array.from({ length: 7 }, (_, i) => ts.slice(2 * i, 2 * i + 2)) }; }
  }
  const std = split(hand.slice(), 4 - melds, true);
  if (std) return { shape: 'std', groups: pairsLast(std) };
  const bySuit = () => [0, 1, 2, 3].map((s) => toTiles(hand).filter((t) => (isHonor(t) ? 3 : suitOf(t)) === s)).filter((g) => g.length);
  if (!melds && needsOrphans(hand) === 0) return { shape: 'orphans', groups: bySuit() };
  if (!melds && needsUnconnected(hand) === 0) return { shape: 'unconnected', groups: bySuit() };
  if (needsKnittedStraight(hand, melds) === 0) {
    for (const k of KNITTED) {
      if (!k.every((t) => hand[t] > 0)) continue;
      const rest = hand.slice(); for (const t of k) rest[t]--;
      const more = split(rest, 1 - melds, true), used = emptyCounts(); for (const t of k) used[t]++;
      if (more) return { shape: 'knitted', groups: [...[0, 1, 2].map((s) => toTiles(used).filter((t) => suitOf(t) === s)), ...pairsLast(more)] };
    }
  }
  return { shape: 'std', groups: [toTiles(hand)] };
}
