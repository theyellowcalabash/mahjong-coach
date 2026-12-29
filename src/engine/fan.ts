/**
 * Scoring for the Chinese national standard (国标麻将, 1998): 80 of its 81 patterns, plus the
 * consensus value of 5 for one melded + one concealed kong (明暗杠), which the standard leaves open.
 * The 81st pattern, flower tiles, is added after the win because it does not count towards the minimum.
 */
import type { Counts, Meld, Tile } from './tiles.ts';
import { KINDS, isDragon, isHonor, isTerminal, isWind, meldTiles, rankOf, suitOf } from './tiles.ts';
import type { Shapes } from './needs.ts';
import { ALL_SHAPES, KNIT, KNITTED, ORPHANS, ORPHAN_TILES, PAIRS, isWin, usefulTiles } from './needs.ts';

export const FAN_VALUES = {
  bigFourWinds: 88, bigThreeDragons: 88, allGreen: 88, nineGates: 88, fourKongs: 88, sevenShiftedPairs: 88, thirteenOrphans: 88,
  allTerminals: 64, littleFourWinds: 64, littleThreeDragons: 64, allHonors: 64, fourConcealedPungs: 64, pureTerminalChows: 64,
  quadrupleChow: 48, fourPureShiftedPungs: 48,
  fourPureShiftedChows: 32, threeKongs: 32, allTerminalsAndHonors: 32,
  sevenPairs: 24, greaterHonorsKnitted: 24, allEvenPungs: 24, fullFlush: 24, pureTripleChow: 24, pureShiftedPungs: 24, upperTiles: 24, middleTiles: 24, lowerTiles: 24,
  pureStraight: 16, threeSuitedTerminalChows: 16, pureShiftedChows: 16, allFives: 16, triplePung: 16, threeConcealedPungs: 16,
  lesserHonorsKnitted: 12, knittedStraight: 12, upperFour: 12, lowerFour: 12, bigThreeWinds: 12,
  mixedStraight: 8, reversibleTiles: 8, mixedTripleChow: 8, mixedShiftedPungs: 8, chickenHand: 8, lastTileDraw: 8, lastTileClaim: 8, outWithReplacement: 8, robbingTheKong: 8,
  allPungs: 6, halfFlush: 6, mixedShiftedChows: 6, allTypes: 6, meldedHand: 6, twoConcealedKongs: 6, twoDragonPungs: 6,
  meldedAndConcealedKong: 5,
  outsideHand: 4, fullyConcealedHand: 4, twoMeldedKongs: 4, lastTile: 4,
  dragonPung: 2, prevalentWind: 2, seatWind: 2, concealedHand: 2, allChows: 2, tileHog: 2, doublePung: 2, twoConcealedPungs: 2, concealedKong: 2, allSimples: 2,
  pureDoubleChow: 1, mixedDoubleChow: 1, shortStraight: 1, twoTerminalChows: 1, pungOfTerminalsOrHonors: 1, meldedKong: 1, oneVoidedSuit: 1, noHonors: 1, edgeWait: 1, closedWait: 1, singleWait: 1, selfDrawn: 1,
} as const;
export type FanId = keyof typeof FAN_VALUES;
export interface FanLine { id: FanId; count: number; value: number; }
export interface FanResult { total: number; lines: FanLine[]; }

export interface WinContext {
  /** Tiles in hand, winning tile included. */
  hand: Counts;
  melds: Meld[];
  winTile: Tile;
  selfDraw: boolean;
  seatWind: number; // 0-3
  roundWind: number; // 0-3
  /** The other three copies are already visible. */
  lastOfKind?: boolean;
  /** Won on a kong replacement tile (self-draw), or by robbing a kong (otherwise). */
  kong?: boolean;
  /** Last tile of the wall, or the discard that follows it. */
  lastTile?: boolean;
}

interface Group { type: 'chow' | 'pung' | 'kong'; tile: Tile; hidden: boolean; melded: boolean; }
type Fans = Partial<Record<FanId, number>>;

const GREEN_SET = new Set([19, 20, 21, 23, 25, 32]);
const REVERSIBLE = new Set([9, 10, 11, 12, 13, 16, 17, 19, 21, 22, 23, 25, 26, 33]);

function sum(f: Fans): number { let s = 0; for (const k in f) s += FAN_VALUES[k as FanId] * (f[k as FanId] as number); return s; }

/** Patterns that depend only on which tiles are present. */
function tileFans(all: Counts, f: Fans) {
  const kinds: Tile[] = [];
  for (let t = 0; t < KINDS; t++) if (all[t]) kinds.push(t);
  const suits = new Set(kinds.filter((t) => t < 27).map(suitOf));
  const honors = kinds.some(isHonor), winds = kinds.some(isWind), dragons = kinds.some(isDragon);
  const ranks = kinds.filter((t) => t < 27).map(rankOf);
  const every = (lo: number, hi: number) => !honors && ranks.every((r) => r >= lo && r <= hi);

  if (kinds.every((t) => GREEN_SET.has(t))) f.allGreen = 1;
  if (suits.size === 0) f.allHonors = 1;
  else if (kinds.every(isTerminal)) f.allTerminals = 1;
  else if (kinds.every((t) => isTerminal(t) || isHonor(t))) f.allTerminalsAndHonors = 1;

  if (suits.size === 1 && !honors) f.fullFlush = 1;
  if (suits.size === 1 && honors && !f.allGreen) f.halfFlush = 1;
  if (suits.size === 2) f.oneVoidedSuit = 1;
  if (suits.size === 3 && winds && dragons) f.allTypes = 1;
  if (every(7, 9)) f.upperTiles = 1; else if (every(6, 9)) f.upperFour = 1;
  if (every(1, 3)) f.lowerTiles = 1; else if (every(1, 4)) f.lowerFour = 1;
  if (every(4, 6)) f.middleTiles = 1;
  if (kinds.every((t) => REVERSIBLE.has(t))) { f.reversibleTiles = 1; delete f.oneVoidedSuit; }
  if (!honors) {
    if (!kinds.some(isTerminal)) f.allSimples = 1; else f.noHonors = 1;
  }
  if (f.middleTiles) delete f.allSimples;
  if (f.fullFlush || f.upperTiles || f.upperFour || f.lowerTiles || f.lowerFour || f.allTerminals) delete f.noHonors;
}

function drawFans(ctx: WinContext, f: Fans) {
  if (ctx.lastTile) f[ctx.selfDraw ? 'lastTileDraw' : 'lastTileClaim'] = 1;
  if (ctx.kong) f[ctx.selfDraw ? 'outWithReplacement' : 'robbingTheKong'] = 1;
  if (ctx.lastOfKind && !f.robbingTheKong) f.lastTile = 1;
  if (ctx.selfDraw && !f.lastTileDraw && !f.outWithReplacement) f.selfDrawn = 1;
}

/** Best way to combine runs into two- and three-run patterns. */
function chowFans(ch: Tile[], f: Fans) {
  const n = ch.length;
  const s = ch.map(suitOf), r = ch.map(rankOf);
  const inc = (k: FanId) => { f[k] = (f[k] ?? 0) + 1; };
  const pairFan = (i: number, j: number): FanId | null => {
    if (s[i] === s[j]) {
      const d = Math.abs(r[i] - r[j]);
      return d === 0 ? 'pureDoubleChow' : d === 3 ? 'shortStraight' : d === 6 ? 'twoTerminalChows' : null;
    }
    return r[i] === r[j] ? 'mixedDoubleChow' : null;
  };
  if (n === 4 && s.every((x) => x === s[0])) {
    const q = [...r].sort((a, b) => a - b), d = q[1] - q[0];
    if (q[2] - q[1] === d && q[3] - q[2] === d) {
      if (d === 0) { f.quadrupleChow = 1; return; }
      if (d === 1 || d === 2) { f.fourPureShiftedChows = 1; return; }
    }
  }
  if (n >= 3) {
    let best: { id: FanId; idx: number[]; extra: FanId | null; v: number } | null = null;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      const id = tripleChow([i, j, k].map((x) => [s[x], r[x]]));
      if (!id) continue;
      const rest = [0, 1, 2, 3].find((x) => x < n && x !== i && x !== j && x !== k);
      const extra = rest === undefined ? null : [i, j, k].map((x) => pairFan(x, rest)).find(Boolean) ?? null;
      const v = FAN_VALUES[id] + (extra ? 1 : 0);
      if (!best || v > best.v) best = { id, idx: [i, j, k], extra, v };
    }
    if (best) { f[best.id] = 1; if (best.extra) inc(best.extra); return; }
  }
  // Only two-run patterns: each new pattern must bring in a run not yet linked, and a run may not
  // be used twice for the same pattern.
  const edges: [number, number, FanId][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const p = pairFan(i, j); if (p) edges.push([i, j, p]); }
  let best: FanId[] = [];
  const go = (e: number, comp: number[], usedBy: string[], acc: FanId[]) => {
    if (acc.length > best.length) best = acc.slice();
    for (let x = e; x < edges.length; x++) {
      const [i, j, p] = edges[x];
      if (comp[i] === comp[j] || usedBy.includes(p + i) || usedBy.includes(p + j)) continue;
      const from = comp[j], to = comp[i];
      go(x + 1, comp.map((c) => (c === from ? to : c)), [...usedBy, p + i, p + j], [...acc, p]);
    }
  };
  go(0, ch.map((_, i) => i), [], []);
  best.forEach(inc);
}
function tripleChow(x: number[][]): FanId | null {
  const q = [...x].sort((a, b) => a[1] - b[1]);
  const [a, b, c] = q.map((y) => y[1]);
  const suits = new Set(q.map((y) => y[0])).size;
  if (suits === 1) {
    if (a === b && b === c) return 'pureTripleChow';
    if (a === 1 && b === 4 && c === 7) return 'pureStraight';
    if (b - a === c - b && (b - a === 1 || b - a === 2)) return 'pureShiftedChows';
  } else if (suits === 3) {
    if (a === b && b === c) return 'mixedTripleChow';
    if (a === 1 && b === 4 && c === 7) return 'mixedStraight';
    if (b - a === 1 && c - b === 1) return 'mixedShiftedChows';
  }
  return null;
}

function pungFans(gs: Group[], f: Fans, ctx: WinContext) {
  const tiles = gs.map((g) => g.tile);
  const winds = tiles.filter(isWind), dragons = tiles.filter(isDragon);
  if (winds.length === 4) f.bigFourWinds = 1;
  else if (winds.length === 3) f.bigThreeWinds = 1; // may become 小四喜 once the pair is known
  if (dragons.length === 3) f.bigThreeDragons = 1;
  else if (dragons.length === 2) f.twoDragonPungs = 1;
  else if (dragons.length === 1) f.dragonPung = 1;
  if (!f.bigFourWinds) {
    if (tiles.includes(27 + ctx.roundWind)) f.prevalentWind = 1;
    if (tiles.includes(27 + ctx.seatWind)) f.seatWind = 1;
  }

  // Same-number and consecutive-number combinations
  const num = tiles.filter((t) => t < 27);
  const n = num.length;
  const s = num.map(suitOf), r = num.map(rankOf);
  let four = false;
  if (n === 4 && s.every((x) => x === s[0])) {
    const q = [...r].sort((a, b) => a - b);
    if (q[3] - q[0] === 3 && new Set(q).size === 4) { f.fourPureShiftedPungs = 1; four = true; }
  }
  if (!four) {
    let best: { id: FanId; extra: number; v: number } | null = null;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      const q = [r[i], r[j], r[k]].sort((a, b) => a - b), ss = new Set([s[i], s[j], s[k]]).size;
      let id: FanId | null = null;
      if (ss === 1 && q[1] - q[0] === 1 && q[2] - q[1] === 1) id = 'pureShiftedPungs';
      if (ss === 3 && q[0] === q[2]) id = 'triplePung';
      if (ss === 3 && q[1] - q[0] === 1 && q[2] - q[1] === 1) id = 'mixedShiftedPungs';
      if (!id) continue;
      const rest = [0, 1, 2, 3].find((x) => x < n && x !== i && x !== j && x !== k);
      const extra = rest !== undefined && [i, j, k].some((x) => r[x] === r[rest]) ? 1 : 0;
      const v = FAN_VALUES[id] + 2 * extra;
      if (!best || v > best.v) best = { id, extra, v };
    }
    if (best) { f[best.id] = 1; if (best.extra) f.doublePung = 1; }
    else {
      const left = [...r]; let d = 0;
      while (left.length) { const x = left.pop()!; const i = left.indexOf(x); if (i >= 0) { left.splice(i, 1); d++; } }
      if (d) f.doublePung = d;
    }
  }

  // Kongs and concealed pungs
  const kongs = gs.filter((g) => g.type === 'kong'), ck = kongs.filter((g) => g.hidden).length, mk = kongs.length - ck;
  if (kongs.length === 4) f.fourKongs = 1;
  else if (kongs.length === 3) f.threeKongs = 1;
  else if (ck === 2) f.twoConcealedKongs = 1;
  else if (mk === 2) f.twoMeldedKongs = 1;
  else if (ck && mk) f.meldedAndConcealedKong = 1;
  else if (ck) f.concealedKong = 1;
  else if (mk) f.meldedKong = 1;
  const cp = gs.filter((g) => g.hidden).length;
  if (cp === 4) f.fourConcealedPungs = 1;
  else if (cp === 3) f.threeConcealedPungs = 1;
  else if (cp === 2 && !f.twoConcealedKongs) f.twoConcealedPungs = 1;

  if (gs.length === 4) {
    if (num.length === 4 && r.every((x) => x % 2 === 0)) f.allEvenPungs = 1; // confirmed with the pair later
    f.allPungs = 1;
  }
  const windsCounted = !!(f.bigFourWinds || f.bigThreeWinds);
  let th = 0;
  for (const t of tiles) {
    if (isTerminal(t)) th++;
    else if (isWind(t) && !windsCounted && t !== 27 + ctx.roundWind && t !== 27 + ctx.seatWind) th++;
  }
  if (th) f.pungOfTerminalsOrHonors = th;
}

/** Splits concealed tiles into `sets` groups and a pair, every possible way. */
function splits(c: Counts, sets: number): { groups: [('chow' | 'pung'), Tile][]; pair: Tile }[] {
  const out: { groups: ['chow' | 'pung', Tile][]; pair: Tile }[] = [];
  const h = c.slice();
  const acc: ['chow' | 'pung', Tile][] = [];
  const walk = (t: number, pair: Tile) => {
    while (t < KINDS && !h[t]) t++;
    if (t >= KINDS) { if (acc.length === sets) out.push({ groups: acc.slice(), pair }); return; }
    if (acc.length >= sets) return;
    if (h[t] >= 3) { h[t] -= 3; acc.push(['pung', t]); walk(t, pair); acc.pop(); h[t] += 3; }
    if (t < 27 && t % 9 <= 6 && h[t + 1] && h[t + 2]) {
      h[t]--; h[t + 1]--; h[t + 2]--; acc.push(['chow', t]); walk(t, pair); acc.pop(); h[t]++; h[t + 1]++; h[t + 2]++;
    }
  };
  for (let p = 0; p < KINDS; p++) if (h[p] >= 2) { h[p] -= 2; walk(0, p); h[p] += 2; }
  return out;
}

function scoreArrangement(ctx: WinContext, all: Counts, gs: Group[], pair: Tile, winIn: Group | 'pair' | 'knitted', knitted: boolean, soleWait: boolean): Fans {
  const f: Fans = {};
  tileFans(all, f);
  const chows = gs.filter((g) => g.type === 'chow'), pungs = gs.filter((g) => g.type !== 'chow');

  if (knitted) f.knittedStraight = 1;
  if (chows.length) chowFans(chows.map((g) => g.tile), f);
  if (pungs.length) pungFans(pungs, f, ctx);

  // Patterns that need the pair
  if (f.bigThreeWinds && isWind(pair)) { delete f.bigThreeWinds; f.littleFourWinds = 1; }
  if (f.twoDragonPungs && isDragon(pair)) { delete f.twoDragonPungs; f.littleThreeDragons = 1; }
  if (f.allEvenPungs && (pair >= 27 || rankOf(pair) % 2 !== 0)) delete f.allEvenPungs;
  if (!pungs.length && pair < 27) f.allChows = 1;
  if (chows.length === 4 && rankOf(pair) === 5 && pair < 27) {
    const at = chows.map((g) => [suitOf(g.tile), rankOf(g.tile)]);
    const has = (s: number, r: number) => at.filter((x) => x[0] === s && x[1] === r).length;
    const ps = suitOf(pair);
    if (has(ps, 1) === 2 && has(ps, 7) === 2) {
      for (const k of ['pureDoubleChow', 'twoTerminalChows', 'fullFlush', 'allChows', 'noHonors'] as FanId[]) delete f[k];
      f.pureTerminalChows = 1;
    } else if ([0, 1, 2].every((s) => s === ps || (has(s, 1) === 1 && has(s, 7) === 1))) {
      for (const k of ['mixedDoubleChow', 'twoTerminalChows', 'allChows', 'noHonors'] as FanId[]) delete f[k];
      f.threeSuitedTerminalChows = 1;
    }
  }
  if (!knitted) {
    const five = (g: Group) => g.tile < 27 && (g.type === 'chow' ? rankOf(g.tile) >= 3 && rankOf(g.tile) <= 5 : rankOf(g.tile) === 5);
    if (pair < 27 && rankOf(pair) === 5 && gs.every(five)) { f.allFives = 1; delete f.allSimples; }
    const outer = (g: Group) => g.tile >= 27 || (g.type === 'chow' ? rankOf(g.tile) === 1 || rankOf(g.tile) === 7 : isTerminal(g.tile));
    if ((pair >= 27 || isTerminal(pair)) && gs.every(outer)) f.outsideHand = 1;
  }

  // Four of a kind used outside a kong
  let hog = 0;
  for (let t = 0; t < KINDS; t++) if (all[t] === 4 && !gs.some((g) => g.type === 'kong' && g.tile === t)) hog++;
  if (hog) f.tileHog = hog;

  // How the hand was finished
  const open = gs.filter((g) => g.melded && !g.hidden).length;
  const melded = gs.filter((g) => g.melded).length;
  drawFans(ctx, f);
  if (!open) {
    if (ctx.selfDraw) { f.fullyConcealedHand = 1; delete f.selfDrawn; }
    else f.concealedHand = 1;
  }
  if (soleWait) {
    if (winIn === 'pair') f.singleWait = 1;
    else if (winIn !== 'knitted' && winIn.type === 'chow') {
      const d = ctx.winTile - winIn.tile, r = rankOf(winIn.tile);
      if (d === 1) f.closedWait = 1;
      else if ((d === 2 && r === 1) || (d === 0 && r === 7)) f.edgeWait = 1;
    }
  }
  if (melded === 4 && open === 4 && !ctx.selfDraw) { f.meldedHand = 1; delete f.singleWait; }

  // Patterns implied by a larger one are not counted again (不重复原则)
  const drop = (when: FanId, ...ids: FanId[]) => { if (f[when]) for (const i of ids) delete f[i]; };
  drop('bigFourWinds', 'allPungs', 'prevalentWind', 'seatWind');
  drop('bigThreeDragons', 'dragonPung', 'twoDragonPungs');
  drop('littleThreeDragons', 'dragonPung', 'twoDragonPungs');
  drop('fourKongs', 'allPungs', 'singleWait');
  drop('allTerminals', 'allPungs', 'pungOfTerminalsOrHonors', 'outsideHand', 'doublePung', 'triplePung', 'noHonors');
  drop('allHonors', 'allPungs', 'pungOfTerminalsOrHonors', 'outsideHand');
  drop('fourConcealedPungs', 'allPungs', 'concealedHand');
  if (f.fourConcealedPungs && f.fullyConcealedHand) { delete f.fullyConcealedHand; if (!f.lastTileDraw && !f.outWithReplacement) f.selfDrawn = 1; }
  drop('quadrupleChow', 'pureShiftedPungs', 'pureDoubleChow', 'tileHog');
  drop('fourPureShiftedPungs', 'pureTripleChow', 'allPungs');
  drop('allTerminalsAndHonors', 'allPungs', 'pungOfTerminalsOrHonors', 'outsideHand');
  drop('allEvenPungs', 'allPungs', 'allSimples');
  drop('allFives', 'allSimples', 'noHonors');
  drop('allChows', 'noHonors');
  return f;
}

function finish(f: Fans): FanResult {
  const lines = (Object.keys(f) as FanId[]).filter((k) => f[k]).map((id) => ({ id, count: f[id] as number, value: FAN_VALUES[id] }));
  lines.sort((a, b) => b.value * b.count - a.value * a.count || b.value - a.value);
  return { total: sum(f), lines };
}

/** Scores a winning hand; returns null if the tiles do not form one. Flowers are added by the game. */
export function score(ctx: WinContext, shapes: Shapes = ALL_SHAPES): FanResult | null {
  const { hand, melds, winTile } = ctx;
  if (!isWin(hand, melds.length, shapes)) return null;
  const all = hand.slice();
  for (const m of melds) for (const t of meldTiles(m)) all[t]++;
  const results: Fans[] = [];
  const base = hand.slice(); base[winTile]--;
  // A fifth copy of a tile held four times still counts as a second wait, as established calculators treat it.
  const soleWait = usefulTiles(base, melds.length, ALL_SHAPES).length === 1
    && !base.some((n, t) => { if (n !== 4) return false; const h = base.slice(); h[t]++; return splits(h, 4 - melds.length).length > 0; });

  const special = (f: Fans) => { drawFans(ctx, f); results.push(f); };
  if (!melds.length) {
    if (shapes & ORPHANS && ORPHAN_TILES.every((t) => hand[t] >= 1)) special({ thirteenOrphans: 1 });
    if (shapes & KNIT && hand.every((n) => n <= 1)) {
      const pat = KNITTED.find((p) => { const s = new Set(p); return hand.every((n, t) => !n || t >= 27 || s.has(t)); });
      if (pat) {
        const honors = hand.slice(27).filter(Boolean).length;
        if (honors === 7) special({ greaterHonorsKnitted: 1 });
        else special(pat.every((t) => hand[t]) ? { lesserHonorsKnitted: 1, knittedStraight: 1 } : { lesserHonorsKnitted: 1 });
      }
    }
    if (hand.every((n) => n % 2 === 0)) {
      const kinds: Tile[] = [];
      hand.forEach((n, t) => { if (n) kinds.push(t); });
      if (kinds.length === 7 && kinds[6] < 27 && kinds[6] - kinds[0] === 6 && suitOf(kinds[0]) === suitOf(kinds[6])) {
        const f: Fans = {}; tileFans(all, f); delete f.fullFlush; delete f.noHonors;
        f.sevenShiftedPairs = 1; special(f);
      } else if (shapes & PAIRS) {
        const f: Fans = {}; tileFans(all, f);
        const hog = hand.filter((n) => n === 4).length;
        if (hog) f.tileHog = hog;
        f.sevenPairs = 1; special(f);
      }
    }
  }

  const meldGroups: Group[] = melds.map((m) => ({ type: m.type, tile: m.tile, hidden: !!m.concealed, melded: true }));
  const nineGates = !melds.length && isNineGates(base);
  const evaluate = (concealed: Counts, sets: number, pattern: Tile[] | null) => {
    for (const sp of splits(concealed, sets)) {
      const own: Group[] = sp.groups.map(([type, tile]) => ({ type, tile, hidden: type === 'pung', melded: false }));
      const homes: (Group | 'pair' | 'knitted')[] = [];
      if (sp.pair === winTile) homes.push('pair');
      for (const g of own) if (g.type === 'chow' ? winTile >= g.tile && winTile <= g.tile + 2 && suitOf(g.tile) === suitOf(winTile) && g.tile < 27 : g.tile === winTile) homes.push(g);
      if (pattern && pattern.includes(winTile)) homes.push('knitted');
      for (const home of homes) {
        const gs = [...meldGroups, ...own.map((g) => (g === home && g.type === 'pung' && !ctx.selfDraw ? { ...g, hidden: false } : g))];
        const f = scoreArrangement(ctx, all, gs, sp.pair, home, !!pattern, soleWait);
        if (nineGates) {
          for (const k of ['fullFlush', 'concealedHand', 'noHonors'] as FanId[]) delete f[k];
          if (f.fullyConcealedHand) { delete f.fullyConcealedHand; if (!f.lastTileDraw && !f.outWithReplacement) f.selfDrawn = 1; }
          if (f.pungOfTerminalsOrHonors) { if (f.pungOfTerminalsOrHonors === 1) delete f.pungOfTerminalsOrHonors; else f.pungOfTerminalsOrHonors = 1; }
          f.nineGates = 1;
        }
        if (!sum(f)) f.chickenHand = 1;
        results.push(f);
      }
    }
  };
  evaluate(hand, 4 - melds.length, null);
  if (shapes & KNIT && melds.length < 2) {
    for (const pat of KNITTED) {
      if (!pat.every((t) => hand[t])) continue;
      const rest = hand.slice(); for (const t of pat) rest[t]--;
      evaluate(rest, 1 - melds.length, pat);
    }
  }
  if (!results.length) return null;
  return finish(results.reduce((a, b) => (sum(b) > sum(a) ? b : a)));
}

const NINE = [3, 1, 1, 1, 1, 1, 1, 1, 3];
/** The thirteen tiles 1112345678999 of one suit. */
export function isNineGates(c: Counts): boolean {
  return [0, 9, 18].some((o) => c.every((n, t) => n === (t >= o && t < o + 9 ? NINE[t - o] : 0)));
}
