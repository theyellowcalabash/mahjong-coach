/**
 * Goals worth at least 8 番. Under the official minimum a fast hand that scores nothing cannot win,
 * so players choose a scoring pattern and build towards it. Each plan knows how many tiles a hand is
 * from it and roughly what it pays.
 */
import type { Counts, Meld, Tile } from '../engine/tiles.ts';
import { KINDS, isHonor, meldTiles, rankOf, suitOf } from '../engine/tiles.ts';
import type { FanId } from '../engine/fan.ts';
import { FAR, KNITTED, needsKnittedStraight, needsOrphans, needsPairs, needsStd, needsUnconnected, suitNeeds } from '../engine/needs.ts';
import type { View } from './view.ts';

export interface Plan {
  id: FanId;
  /** Typical final value, and how often a finished hand reaches the minimum. */
  est: number;
  reach: number;
  need(h: Counts, melds: Meld[]): number;
  /** Claims can speed it up. */
  open: boolean;
  chows?: Tile[];
}

const plans: Plan[] = [];
const addChows = (id: FanId, chows: Tile[], est: number, reach = 1) => {
  const tiles = chows.map((t) => [t, t + 1, t + 2]);
  plans.push({
    id, est, reach, open: true, chows,
    need(h, melds) {
      let free = 4 - chows.length, todo = tiles;
      if (melds.length) {
        const left = chows.slice();
        for (const m of melds) { const i = m.type === 'chow' ? left.indexOf(m.tile) : -1; if (i >= 0) left.splice(i, 1); else free--; }
        if (free < 0) return FAR;
        todo = left.map((t) => [t, t + 1, t + 2]);
      }
      const r = h.slice(); let miss = 0;
      for (const c of todo) for (const t of c) if (r[t] > 0) r[t]--; else miss++;
      return miss + needsStd(r, 4 - free);
    },
  });
};
const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
for (let r = 0; r < 7; r++) addChows('mixedTripleChow', [r, 9 + r, 18 + r], 11);
for (const p of PERMS) addChows('mixedStraight', p.map((s, i) => s * 9 + i * 3), 10);
for (const p of PERMS) for (let r = 0; r < 5; r++) addChows('mixedShiftedChows', p.map((s, i) => s * 9 + r + i), 9, 0.6);
for (let s = 0; s < 3; s++) {
  addChows('pureStraight', [0, 3, 6].map((x) => s * 9 + x), 19);
  for (let r = 0; r < 5; r++) addChows('pureShiftedChows', [0, 1, 2].map((x) => s * 9 + r + x), 19);
  for (let r = 0; r < 3; r++) addChows('pureShiftedChows', [0, 2, 4].map((x) => s * 9 + r + x), 19);
}
const addMask = (id: FanId, ok: (t: Tile) => boolean, est: number, reach = 1) => {
  const mask = Array.from({ length: KINDS }, (_, t) => ok(t));
  plans.push({
    id, est, reach, open: true,
    need(h, melds) {
      for (const m of melds) for (const t of meldTiles(m)) if (!mask[t]) return FAR;
      return needsStd(h.map((n, t) => (mask[t] ? n : 0)), melds.length);
    },
  });
};
for (let s = 0; s < 3; s++) {
  addMask('halfFlush', (t) => isHonor(t) || suitOf(t) === s, 10, 0.75);
  addMask('fullFlush', (t) => suitOf(t) === s, 28);
}
addMask('lowerFour', (t) => t < 27 && rankOf(t) <= 4, 16);
addMask('upperFour', (t) => t < 27 && rankOf(t) >= 6, 16);
addMask('lowerTiles', (t) => t < 27 && rankOf(t) <= 3, 28);
addMask('middleTiles', (t) => t < 27 && rankOf(t) >= 4 && rankOf(t) <= 6, 28);
addMask('upperTiles', (t) => t < 27 && rankOf(t) >= 7, 28);
const REV = new Set([9, 10, 11, 12, 13, 16, 17, 19, 21, 22, 23, 25, 26, 33]);
addMask('reversibleTiles', (t) => REV.has(t), 11);
plans.push({
  id: 'allPungs', est: 11, reach: 0.75, open: true,
  need(h, melds) {
    if (melds.some((m) => m.type === 'chow')) return FAR;
    const c = [...h].sort((a, b) => b - a), k = 4 - melds.length;
    let n = 0;
    for (let i = 0; i < k; i++) n += Math.max(0, 3 - c[i]);
    return n + Math.max(0, 2 - c[k]);
  },
});
plans.push({
  id: 'allTypes', est: 9, reach: 0.55, open: true,
  need(h, melds) {
    const cat = (t: Tile) => (t < 27 ? suitOf(t) : t < 31 ? 3 : 4);
    const done = [0, 0, 0, 0, 0];
    for (const m of melds) if (++done[cat(m.tile)] > 1) return FAR;
    const set = [0, 0, 0, 0, 0], pair = [0, 0, 0, 0, 0];
    for (let s = 0; s < 3; s++) { set[s] = done[s] ? 0 : suitNeeds(h, s, 1, 0); pair[s] = done[s] ? FAR : suitNeeds(h, s, 0, 1); }
    const top = (a: number, b: number) => { let m = 0; for (let t = a; t < b; t++) if (h[t] > m) m = h[t]; return m; };
    const w = top(27, 31), d = top(31, 34);
    set[3] = done[3] ? 0 : Math.max(0, 3 - w); pair[3] = done[3] ? FAR : Math.max(0, 2 - w);
    set[4] = done[4] ? 0 : Math.max(0, 3 - d); pair[4] = done[4] ? FAR : Math.max(0, 2 - d);
    const total = set.reduce((a, b) => a + b, 0);
    return Math.min(...set.map((x, i) => total - x + pair[i]));
  },
});
plans.push({ id: 'sevenPairs', est: 27, reach: 1, open: false, need: (h, m) => (m.length ? FAR : needsPairs(h)) });
plans.push({ id: 'thirteenOrphans', est: 88, reach: 1, open: false, need: (h, m) => (m.length ? FAR : needsOrphans(h)) });
plans.push({ id: 'lesserHonorsKnitted', est: 16, reach: 1, open: false, need: (h, m) => (m.length ? FAR : needsUnconnected(h)) });
plans.push({ id: 'knittedStraight', est: 14, reach: 1, open: true, need: (h, m) => (m.length > 1 ? FAR : needsKnittedStraight(h, m.length)) });

export const PLANS: readonly Plan[] = plans;

/** Chance per go-around that an opponent throws a given unseen tile, relative to drawing it. */
export const DISCARD_RATE = 0.85;
/** Chance per go-around that somebody else wins first. */
export const HAZARD_8 = 0.035;

/** Tuned by self-play (scripts/tune.ts). */
export const TUNE = { decay: 0.42, pay: 1.5, second: 0.15, claim: 0.5, laterExp: 1.8, laterMin: 0.12, hazard: 0.035 };
const payout = (points: number) => 24 + TUNE.pay * points;

/** Chance to clear `n` stages within `turns` go-arounds when the current stage succeeds with chance q each time. */
export function chain(q: number, n: number, turns: number, hazard: number): number {
  let prev = new Array(turns + 1).fill(1); // zero stages left: done
  for (let j = 1; j <= n; j++) {
    const qj = j === n ? q : Math.max(TUNE.laterMin, Math.min(q, q * Math.pow(j / n, TUNE.laterExp)));
    const cur = [0];
    for (let t = 1; t <= turns; t++) cur[t] = (1 - hazard) * (qj * prev[j === 1 ? t : t - 1] + (1 - qj) * cur[t - 1]);
    prev = cur;
  }
  return prev[turns];
}

export interface PlanChance { plan: Plan; needs: number; value: number; chance: number; useful: Tile[]; }

function bonus(plan: Plan, v: View, h: Counts): { est: number; reach: number } {
  let extra = 0;
  const pung = (t: Tile) => h[t] >= 3 || v.melds.some((m) => m.type !== 'chow' && m.tile === t);
  for (let t = 31; t < 34; t++) if (pung(t)) extra += 2;
  if (pung(27 + v.seatWind)) extra += 2;
  if (pung(27 + v.roundWind)) extra += 2;
  return plan.reach < 1 && extra ? { est: plan.est + extra, reach: Math.min(1, plan.reach + 0.15 * extra) } : { est: plan.est + (plan.reach === 1 ? extra : 0), reach: plan.reach };
}

/** Rates the scoring goals open to a 13-tile hand (fewer with melds), best first. */
export function ratePlans(v: View, h: Counts, candidates: readonly Plan[] = PLANS, keep = 6): PlanChance[] {
  const turns = Math.max(1, Math.floor(v.left / 4)), U = Math.max(1, v.unseenTotal);
  const rough: { plan: Plan; n: number; s: number }[] = [];
  for (const plan of candidates) {
    const n = plan.need(h, v.melds);
    if (n > 8) continue;
    rough.push({ plan, n, s: plan.reach * payout(plan.est) * Math.pow(TUNE.decay, n) });
  }
  rough.sort((a, b) => b.s - a.s);
  const out: PlanChance[] = [];
  for (const { plan, n } of rough.slice(0, keep)) {
    if (n === 0) continue;
    let q = 0; const useful: Tile[] = [];
    for (let t = 0; t < KINDS; t++) {
      if (!v.unseen[t] || h[t] >= 4) continue;
      h[t]++;
      if (plan.need(h, v.melds) < n) {
        useful.push(t);
        const looks = n === 1 ? 1 + 3 * DISCARD_RATE : !plan.open ? 1 : h[t] >= 3 ? 1 + 3 * DISCARD_RATE : t < 27 ? 1 + DISCARD_RATE : 1;
        q += (v.unseen[t] / U) * looks;
      }
      h[t]--;
    }
    const b = bonus(plan, v, h);
    const chance = b.reach * chain(Math.min(0.95, q), n, turns, TUNE.hazard);
    out.push({ plan, needs: n, chance, value: chance * payout(b.est), useful });
  }
  return out.sort((a, b) => b.value - a.value);
}
const blend = (r: PlanChance[]) => (r[0]?.value ?? 0) + TUNE.second * ((r[1]?.value ?? 0) + 0.5 * (r[2]?.value ?? 0) + 0.25 * (r[3]?.value ?? 0));

/** Expected chips from the goals open to a hand waiting for its next tile. */
export const planValue = (v: View): number => blend(ratePlans(v, v.hand.slice()));

export function planDiscards(v: View): { tile: Tile; value: number; plans: PlanChance[] }[] {
  const h = v.hand.slice();
  // Keep only goals that are realistic for the full hand
  const near = PLANS.map((p) => ({ p, s: p.reach * payout(p.est) * Math.pow(TUNE.decay, p.need(h, v.melds)) })).sort((a, b) => b.s - a.s).slice(0, 14).map((x) => x.p);
  const out: { tile: Tile; value: number; plans: PlanChance[] }[] = [];
  for (let t = 0; t < KINDS; t++) {
    if (!h[t]) continue;
    h[t]--;
    const r = ratePlans(v, h, near, 5);
    out.push({ tile: t, value: blend(r), plans: r });
    h[t]++;
  }
  return out.sort((a, b) => b.value - a.value);
}
export function planDiscard(v: View): { tile: Tile; value: number } { return planDiscards(v)[0]; }
export { KNITTED };
