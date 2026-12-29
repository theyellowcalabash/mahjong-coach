/**
 * How far a hand is from winning.
 *
 * needs(hand) is the exact minimum number of tiles that must be drawn to complete a winning hand:
 * 0 = already won, 1 = ready (听牌), 2 = one away from ready, and so on.
 * For the standard shape each suit is solved once by dynamic programming and memoised, then the
 * four suits are combined.
 */
import type { Counts, Tile } from './tiles.ts';
import { KINDS } from './tiles.ts';

export const STD = 1, PAIRS = 2, ORPHANS = 4, KNIT = 8;
/** KNIT covers 全不靠 / 七星不靠 and the related 组合龙. */
export type Shapes = number;
export const ALL_SHAPES = STD | PAIRS | ORPHANS | KNIT;
export const FAR = 99;

const POW5 = [1, 5, 25, 125, 625, 3125, 15625, 78125, 390625];
const numIndex = new Int32Array(1953125);
const honIndex = new Int32Array(78125);
let pool = new Uint8Array(10 * 4096);
let used = 1; // slot 0 = "not computed"

function slot(): number {
  if ((used + 1) * 10 > pool.length) { const p = new Uint8Array(pool.length * 2); p.set(pool); pool = p; }
  return used++;
}

// dp state: m sets (0-4), p pair (0-1), a runs started one back, b runs started two back
const S = 5 * 2 * 5 * 5;
let cur = new Uint8Array(S), nxt = new Uint8Array(S);
function solveNumber(key: number): number {
  cur.fill(FAR); cur[0] = 0;
  let k = key;
  for (let i = 0; i < 9; i++) {
    const have = k % 5; k = (k / 5) | 0;
    nxt.fill(FAR);
    for (let m = 0; m < 5; m++) for (let p = 0; p < 2; p++) for (let a = 0; a < 5; a++) for (let b = 0; a + b < 5; b++) {
      const v = cur[(((m * 2 + p) * 5) + a) * 5 + b];
      if (v >= FAR) continue;
      const maxC = i <= 6 ? 4 - m : 0;
      for (let c = 0; c <= maxC && a + b + c <= 4; c++) for (let q = 0; q < 2 && m + c + q <= 4; q++) for (let j = 0; j + p < 2; j++) {
        const target = a + b + c + 3 * q + 2 * j;
        if (target > 4) continue;
        const cost = v + (target > have ? target - have : 0);
        const s = ((((m + c + q) * 2 + p + j) * 5) + c) * 5 + a;
        if (cost < nxt[s]) nxt[s] = cost;
      }
    }
    const t = cur; cur = nxt; nxt = t;
  }
  const id = slot(), o = id * 10;
  for (let m = 0; m < 5; m++) for (let p = 0; p < 2; p++) pool[o + p * 5 + m] = cur[((m * 2 + p) * 5) * 5];
  return id;
}
function solveHonor(key: number): number {
  const d = new Uint8Array(10).fill(FAR); d[0] = 0;
  let k = key;
  for (let i = 0; i < 7; i++) {
    const have = k % 5; k = (k / 5) | 0;
    const c3 = have >= 3 ? 0 : 3 - have, c2 = have >= 2 ? 0 : 2 - have;
    for (let p = 1; p >= 0; p--) for (let m = 4; m >= 0; m--) {
      let v = d[p * 5 + m];
      if (m > 0) v = Math.min(v, d[p * 5 + m - 1] + c3);
      if (p > 0) v = Math.min(v, d[m] + c2);
      d[p * 5 + m] = Math.min(v, FAR);
    }
  }
  const id = slot(); pool.set(d, id * 10);
  return id;
}
const numSlot = (key: number) => numIndex[key] || (numIndex[key] = solveNumber(key));
const honSlot = (key: number) => honIndex[key] || (honIndex[key] = solveHonor(key));

export interface Keys { k: [number, number, number, number]; }
export function keysOf(c: Counts): [number, number, number, number] {
  let a = 0, b = 0, d = 0, h = 0;
  for (let i = 8; i >= 0; i--) { a = a * 5 + c[i]; b = b * 5 + c[9 + i]; d = d * 5 + c[18 + i]; }
  for (let i = 6; i >= 0; i--) h = h * 5 + c[27 + i];
  return [a, b, d, h];
}
const ab = new Uint8Array(10), cd = new Uint8Array(10);
function conv(x: number, y: number, out: Uint8Array, sets: number) {
  const X = x * 10, Y = y * 10;
  for (let m = 0; m <= sets; m++) {
    let n0 = FAR, n1 = FAR;
    for (let i = 0; i <= m; i++) {
      const x0 = pool[X + i], x1 = pool[X + 5 + i], y0 = pool[Y + m - i], y1 = pool[Y + 5 + m - i];
      if (x0 + y0 < n0) n0 = x0 + y0;
      if (x0 + y1 < n1) n1 = x0 + y1;
      if (x1 + y0 < n1) n1 = x1 + y0;
    }
    out[m] = n0; out[5 + m] = n1;
  }
}
/** Tiles needed for `sets` sets plus a pair, from per-suit keys. */
export function needsKeys(a: number, b: number, d: number, h: number, sets: number): number {
  const sa = numSlot(a), sb = numSlot(b), sd = numSlot(d), sh = honSlot(h);
  conv(sa, sb, ab, sets); conv(sd, sh, cd, sets);
  let best = FAR;
  for (let m = 0; m <= sets; m++) {
    const v = Math.min(ab[m] + cd[5 + sets - m], ab[5 + m] + cd[sets - m]);
    if (v < best) best = v;
  }
  return best;
}
export function needsStd(c: Counts, melds: number): number {
  const k = keysOf(c);
  return needsKeys(k[0], k[1], k[2], k[3], 4 - melds);
}

export function needsPairs(c: Counts): number {
  let p = 0;
  for (let i = 0; i < KINDS; i++) p += c[i] >> 1;
  return p >= 7 ? 0 : 7 - p;
}

export const ORPHAN_TILES = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
export function needsOrphans(c: Counts): number {
  let kinds = 0, pair = 0;
  for (const t of ORPHAN_TILES) { if (c[t]) kinds++; if (c[t] > 1) pair = 1; }
  return 14 - kinds - pair;
}

/** The six ways to deal 147 / 258 / 369 to the three suits; each entry lists nine tiles. */
export const KNITTED: Tile[][] = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((p) =>
  p.flatMap((off, suit) => [0, 3, 6].map((r) => suit * 9 + off + r)));

/** 全不靠: fourteen different tiles out of one knitted pattern plus the seven honors. */
export function needsUnconnected(c: Counts): number {
  let hon = 0;
  for (let t = 27; t < 34; t++) if (c[t]) hon++;
  let best = 0;
  for (const pat of KNITTED) { let n = 0; for (const t of pat) if (c[t]) n++; if (n > best) best = n; }
  return Math.max(0, 14 - hon - best);
}
/** 组合龙: a knitted straight, one ordinary set and a pair. */
export function needsKnittedStraight(c: Counts, melds: number): number {
  if (melds > 1) return FAR;
  let best = FAR;
  for (const pat of KNITTED) {
    let miss = 0;
    const r = c.slice();
    for (const t of pat) if (r[t]) r[t]--; else miss++;
    if (miss >= best) continue;
    const v = miss + needsStd(r, 3 + melds);
    if (v < best) best = v;
  }
  return best;
}

export function needs(c: Counts, melds: number, shapes: Shapes): number {
  let n = needsStd(c, melds);
  if (melds === 0) {
    if (shapes & PAIRS) n = Math.min(n, needsPairs(c));
    if (shapes & ORPHANS) n = Math.min(n, needsOrphans(c));
    if (shapes & KNIT) n = Math.min(n, needsUnconnected(c));
  }
  if (shapes & KNIT && melds < 2) n = Math.min(n, needsKnittedStraight(c, melds));
  return n;
}
/** Which shape a hand is closest to. */
export function closestShape(c: Counts, melds: number, shapes: Shapes): { shape: 'std' | 'pairs' | 'orphans' | 'unconnected' | 'knitted'; needs: number } {
  const o: { shape: 'std' | 'pairs' | 'orphans' | 'unconnected' | 'knitted'; needs: number }[] = [{ shape: 'std', needs: needsStd(c, melds) }];
  if (melds === 0) {
    if (shapes & PAIRS) o.push({ shape: 'pairs', needs: needsPairs(c) });
    if (shapes & ORPHANS) o.push({ shape: 'orphans', needs: needsOrphans(c) });
    if (shapes & KNIT) o.push({ shape: 'unconnected', needs: needsUnconnected(c) });
  }
  if (shapes & KNIT && melds < 2) o.push({ shape: 'knitted', needs: needsKnittedStraight(c, melds) });
  return o.reduce((a, b) => (b.needs < a.needs ? b : a));
}
export const isWin = (c: Counts, melds: number, shapes: Shapes) => needs(c, melds, shapes) === 0;

/** Tiles that bring a hand one step closer. The hand should hold 13 tiles (minus 3 per meld). */
export function usefulTiles(c: Counts, melds: number, shapes: Shapes, now = needs(c, melds, shapes)): Tile[] {
  const out: Tile[] = [];
  for (let t = 0; t < KINDS; t++) {
    if (c[t] >= 4) continue;
    c[t]++;
    if (needs(c, melds, shapes) < now) out.push(t);
    c[t]--;
  }
  return out;
}
export function waits(c: Counts, melds: number, shapes: Shapes): Tile[] {
  return needs(c, melds, shapes) === 1 ? usefulTiles(c, melds, shapes, 1) : [];
}

/** Tiles needed to form exactly `sets` sets and `pair` pairs inside one suit (0-2), or among the honors (3). */
export function suitNeeds(c: Counts, suit: number, sets: number, pair: 0 | 1): number {
  const k = keysOf(c)[suit];
  return pool[(suit < 3 ? numSlot(k) : honSlot(k)) * 10 + pair * 5 + sets];
}
