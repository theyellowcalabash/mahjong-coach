/**
 * Win-chance model. From a hand waiting for its next tile it follows every draw that brings the hand
 * closer, picks the best discard each time, and works out the chance of finishing before the wall runs
 * out or somebody else wins. The result is an estimate: opponents' hands are unknown and are treated
 * as a random share of the unseen tiles.
 */
import type { Counts, Tile } from '../engine/tiles.ts';
import { KINDS } from '../engine/tiles.ts';
import { needsStd } from '../engine/needs.ts';
import type { View } from './view.ts';
import { RIVAL_WINS } from './risk.ts';

/** How often an opponent discards a given unseen tile compared with drawing it. Fitted in self-play. */
export const LOOK = { win: 0.8, pung: 0.8, chow: 0.8 };
/** Typical chance per go-around of clearing each stage, used beyond the exact horizon. */
const TYPICAL = [0, 0.17, 0.3, 0.42, 0.52, 0.6, 0.66, 0.7, 0.74, 0.78, 0.8, 0.8, 0.8, 0.8, 0.8];

export interface Leaf {
  /** Value of winning on tile t: by drawing it, and by claiming a discard. Zero when it is not a legal win. */
  (h: Counts, t: Tile): { draw: number; discard: number };
}
export interface ModelOptions {
  /** Distance to the goal being pursued. */
  need: (h: Counts) => number;
  leaf: Leaf;
  /** Whether claims from opponents help this goal. */
  open: boolean;
  /** Follow draws exactly from this many needed tiles; estimate beyond it. */
  exactFrom: number;
  /** Also look one step ahead from hands this far away, so every candidate gets the same depth. */
  lookahead?: number;
  budget: number;
  /** Typical payoff used by the estimate. */
  typical: number;
}
type Curve = Float64Array;

export class Model {
  readonly turns: number;
  private hz: number[] = [];
  private memo = new Map<string, Curve>();
  private spent = 0;
  private v: View;
  private o: ModelOptions;
  constructor(v: View, o: ModelOptions) {
    this.v = v; this.o = o;
    this.turns = Math.max(1, Math.floor(v.left / 4));
    const table = RIVAL_WINS[v.rules.minFan ? 'official' : 'fast'];
    for (let t = 0; t <= this.turns; t++) this.hz[t] = table[Math.min(t, table.length - 1)];
  }

  /** Expected value of a hand waiting for its next tile, with every remaining go-around available. */
  value(h: Counts): number { return this.curve(h.slice(), this.o.need(h))[this.turns]; }

  private key(h: Counts) { let s = ''; for (let i = 0; i < KINDS; i++) s += h[i]; return s; }

  private looks(h: Counts, t: Tile, stdNow: number): number {
    if (!this.o.open) return 1;
    // h already includes t
    if (needsStd(h, this.v.melds.length) >= stdNow) return 1;
    if (h[t] >= 3) return 1 + 3 * LOOK.pung;
    return t < 27 ? 1 + LOOK.chow : 1;
  }

  private curve(h: Counts, n: number): Curve {
    const k = this.key(h);
    const seen = this.memo.get(k);
    if (seen) return seen;
    const T = this.turns, U = Math.max(1, this.v.unseenTotal), out = new Float64Array(T + 1);
    if (n <= 0) { this.memo.set(k, out); return out; }
    if (n === 1) {
      let p = 0, gain = 0;
      for (let t = 0; t < KINDS; t++) {
        if (!this.v.unseen[t] || h[t] >= 4) continue;
        h[t]++;
        if (this.o.need(h) === 0) {
          const w = this.o.leaf(h, t), u = this.v.unseen[t] / U;
          if (w.draw) { p += u; gain += u * w.draw; }
          if (w.discard) { p += 3 * LOOK.win * u; gain += 3 * LOOK.win * u * w.discard; }
        }
        h[t]--;
      }
      const s = p > 0.95 ? 0.95 / p : 1; p *= s; gain *= s;
      for (let t = 1; t <= T; t++) out[t] = (1 - this.hz[t]) * (gain + (1 - p) * out[t - 1]);
      this.memo.set(k, out);
      return out;
    }
    const stdNow = this.o.open ? needsStd(h, this.v.melds.length) : 0;
    const steps: { t: Tile; q: number }[] = [];
    let q = 0;
    for (let t = 0; t < KINDS; t++) {
      if (!this.v.unseen[t] || h[t] >= 4) continue;
      h[t]++;
      if (this.o.need(h) < n) { const x = (this.v.unseen[t] / U) * this.looks(h, t, stdNow); steps.push({ t, q: x }); q += x; }
      h[t]--;
    }
    const cap = q > 0.95 ? 0.95 / q : 1;
    if ((n > this.o.exactFrom && n !== this.o.lookahead) || this.spent > this.o.budget) { this.estimate(out, n, q * cap); this.memo.set(k, out); return out; }
    this.spent += steps.length;
    const next = steps.map(({ t, q: x }) => { h[t]++; const c = this.afterDiscard(h, n - 1); h[t]--; return { x: x * cap, c }; });
    for (let t = 1; t <= T; t++) {
      let g = (1 - q * cap) * out[t - 1];
      for (const s of next) g += s.x * s.c[t - 1];
      out[t] = (1 - this.hz[t]) * g;
    }
    this.memo.set(k, out);
    return out;
  }

  /** Best continuation after drawing, over the discards that keep the progress just made. */
  private afterDiscard(h: Counts, n: number): Curve {
    const T = this.turns, best = new Float64Array(T + 1);
    const keep: { d: Tile; u: number }[] = [];
    for (let d = 0; d < KINDS; d++) {
      if (!h[d]) continue;
      h[d]--;
      if (this.o.need(h) === n) {
        let u = 0;
        if (n > 1) for (let t = 0; t < KINDS; t++) if (this.v.unseen[t] && h[t] < 4) { h[t]++; if (this.o.need(h) < n) u += this.v.unseen[t]; h[t]--; }
        keep.push({ d, u });
      }
      h[d]++;
    }
    if (n > 1) keep.sort((a, b) => b.u - a.u).splice(3);
    for (const { d } of keep) {
      h[d]--; const c = this.curve(h, n); h[d]++;
      for (let t = 0; t <= T; t++) if (c[t] > best[t]) best[t] = c[t];
    }
    return best;
  }

  /** Beyond the exact horizon: this stage as measured, later stages at typical speed. */
  private estimate(out: Curve, n: number, q: number) {
    const T = this.turns;
    let prev: Curve = new Float64Array(T + 1).fill(this.o.typical);
    for (let j = 1; j <= n; j++) {
      const qj = j === n ? q : TYPICAL[j], cur: Curve = j === n ? out : new Float64Array(T + 1);
      for (let t = 1; t <= T; t++) cur[t] = (1 - this.hz[t]) * (qj * prev[j === 1 ? t : t - 1] + (1 - qj) * cur[t - 1]);
      prev = cur;
    }
  }
}
