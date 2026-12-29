/**
 * The coach: rates every legal choice, names the best one and says why.
 * Without scoring, choices are rated by estimated chance to win. With the official 8-fan minimum they
 * are rated by expected chips, because a hand below the minimum cannot win at all.
 */
import type { Counts, Meld, Tile } from '../engine/tiles.ts';
import { KINDS, meldTiles } from '../engine/tiles.ts';
import type { FanId } from '../engine/fan.ts';
import { score } from '../engine/fan.ts';
import type { Claim, Game, TurnAction } from '../engine/game.ts';
import { payments, turnActions, winScore } from '../engine/game.ts';
import { closestShape, needs, usefulTiles } from '../engine/needs.ts';
import type { Policy } from './bots.ts';
import { Model } from './model.ts';
import type { PlanChance } from './plans.ts';
import { PLANS, planDiscards, ratePlans } from './plans.ts';
import { discardRisk } from './risk.ts';
import type { View } from './view.ts';
import { viewOf } from './view.ts';

export type Choice = TurnAction | Claim;
export interface Rated {
  choice: Choice;
  /** For claims: the discard that follows. */
  then?: Tile;
  /** Win chance (0-1) without scoring; expected chips with scoring. */
  value: number;
  /** Tiles still needed after this choice (1 = ready). */
  needs: number;
  useful: Tile[];
  /** Unseen copies of those useful tiles. */
  usefulCount: number;
  /** Chance this discard is won on by an opponent. */
  risk: number;
  /** With scoring: the goal it keeps open. */
  plan?: { id: FanId; needs: number };
}
export interface Analysis { unit: 'win' | 'chips'; options: Rated[]; best: Rated; shape: ReturnType<typeof closestShape>['shape']; plans: { id: FanId; needs: number; value: number }[]; }

const unseenOf = (v: View, ts: Tile[]) => ts.reduce((a, t) => a + v.unseen[t], 0);
export const sameChoice = (a: Choice, b: Choice) => a.t === b.t && (a as { tile?: Tile }).tile === (b as { tile?: Tile }).tile;

/* ---------- chance to win, no minimum ---------- */

/** Up to three missing tiles are followed to the end; from further away, one step and then typical speeds. */
function fastModel(v: View, n: number): Model {
  const m = v.melds.length, sh = v.rules.shapes;
  return new Model(v, { need: (h) => needs(h, m, sh), leaf: () => ({ draw: 1, discard: 1 }), open: true, exactFrom: n <= 3 ? 3 : 0, lookahead: n, budget: 20000, typical: 1 });
}
function rateFast(v: View): Rated[] {
  const h = v.hand.slice(), m = v.melds.length, sh = v.rules.shapes;
  const list: { t: Tile; n: number; useful: Tile[]; u: number }[] = [];
  for (let t = 0; t < KINDS; t++) {
    if (!h[t]) continue;
    h[t]--;
    const n = needs(h, m, sh), useful = usefulTiles(h, m, sh, n);
    list.push({ t, n, useful, u: unseenOf(v, useful) });
    h[t]++;
  }
  const min = Math.min(...list.map((x) => x.n));
  const model = fastModel(v, min);
  const rated: Rated[] = list.map((x) => {
    const risk = discardRisk(x.t, v.visible, v.left, 'fast');
    let value = 0;
    if (x.n === min) { h[x.t]--; value = model.value(h); h[x.t]++; }
    return { choice: { t: 'discard', tile: x.t }, value: value * (1 - risk), needs: x.n, useful: x.useful, usefulCount: x.u, risk };
  });
  const top = Math.max(...rated.filter((r) => r.needs === min).map((r) => r.value));
  const back = fastModel(v, 99);
  for (const r of rated) if (r.needs > min) {
    const t = (r.choice as { tile: Tile }).tile;
    h[t]--; r.value = Math.min(0.9 ** (r.needs - min) * top, back.value(h) * (1 - r.risk)); h[t]++;
  }
  return rated.sort((a, b) => b.value - a.value || b.usefulCount - a.usefulCount);
}

/* ---------- expected chips, 8-fan minimum ---------- */

class ChipRater {
  private models = new Map<string, Model>();
  private scores = new Map<string, { draw: number; discard: number }>();
  private v: View;
  constructor(v: View) { this.v = v; }
  private leaf = (h: Counts, t: Tile) => {
    const k = h.join('') + t, hit = this.scores.get(k);
    if (hit) return hit;
    const v = this.v, base = { hand: h, melds: v.melds, winTile: t, seatWind: v.seatWind, roundWind: v.roundWind, lastOfKind: v.visible[t] === 3 };
    const pay = (self: boolean) => { const f = score({ ...base, selfDraw: self }, v.rules.shapes); return f && f.total >= v.rules.minFan ? payments(f.total, 0, self ? undefined : 1)[0] : 0; };
    const r = { draw: pay(true), discard: pay(false) };
    this.scores.set(k, r);
    return r;
  };
  model(id: string, need: (h: Counts) => number, open: boolean, typical: number): Model {
    let m = this.models.get(id);
    if (!m) this.models.set(id, m = new Model(this.v, { need, leaf: this.leaf, open, exactFrom: 3, budget: 160, typical }));
    return m;
  }
  /** Value of a waiting hand: its best goal, plus a little for each alternative it keeps open. */
  value(h: Counts, plans: PlanChance[]): { value: number; best?: PlanChance } {
    const v = this.v, melds = v.melds;
    const vals: { x: number; p?: PlanChance }[] = [];
    for (const p of plans.slice(0, 4)) {
      let x = p.value * 0.5; // the quick estimate runs about twice too high from this far away
      if (p.needs <= 3) x = this.model(String(PLANS.indexOf(p.plan)), (c) => p.plan.need(c, melds), p.plan.open, 0).value(h);
      vals.push({ x, p });
    }
    const n = needs(h, melds.length, v.rules.shapes);
    if (n <= 2) vals.push({ x: this.model('any', (c) => needs(c, melds.length, v.rules.shapes), true, 0).value(h) });
    vals.sort((a, b) => b.x - a.x);
    return { value: (vals[0]?.x ?? 0) + 0.15 * (vals[1]?.x ?? 0), best: vals.find((y) => y.p)?.p };
  }
}
const RISK_COST = 15; // average value of a winning hand: what the discarder pays on top of the 8 everyone pays

function rateChips(v: View, depth: number): Rated[] {
  const h = v.hand.slice(), m = v.melds.length, sh = v.rules.shapes;
  const rough = planDiscards(v), rater = new ChipRater(v);
  const near = needs(h, m, sh) <= 2;
  return rough.map((r, i) => {
    const t = r.tile;
    h[t]--;
    const n = needs(h, m, sh);
    const fine = i < depth || (near && n <= 1);
    const val = fine ? rater.value(h, r.plans) : { value: r.value, best: r.plans[0] };
    const risk = discardRisk(t, v.visible, v.left, 'official');
    const best = val.best ?? r.plans[0];
    const useful = best ? best.useful : usefulTiles(h, m, sh, n);
    h[t]++;
    return {
      choice: { t: 'discard', tile: t } as Choice, value: (fine ? val.value : Math.min(val.value, r.value)) * (1 - risk) - risk * RISK_COST,
      needs: best ? best.needs : n, useful, usefulCount: unseenOf(v, useful), risk, plan: best && { id: best.plan.id, needs: best.needs }, fine,
    };
  }).sort((a, b) => Number(b.fine) - Number(a.fine) || b.value - a.value)
    // Choices that were not examined closely never outrank those that were
    .map((r, _, all) => { const floor = Math.min(...all.filter((x) => x.fine).map((x) => x.value)); return r.fine ? r : { ...r, value: Math.min(r.value, floor) }; })
    .sort((a, b) => b.value - a.value);
}

const rate = (v: View, depth = 6): Rated[] => (v.rules.minFan ? rateChips(v, depth) : rateFast(v));

function waiting(v: View): number {
  if (!v.rules.minFan) { const n = needs(v.hand, v.melds.length, v.rules.shapes); return fastModel(v, n).value(v.hand); }
  return new ChipRater(v).value(v.hand.slice(), ratePlans(v, v.hand.slice())).value;
}

function plansFor(v: View, h: Counts): Analysis['plans'] {
  if (!v.rules.minFan) return [];
  const seen = new Set<FanId>();
  return ratePlans(v, h, PLANS, 8).filter((p) => !seen.has(p.plan.id) && seen.add(p.plan.id)).slice(0, 3).map((p) => ({ id: p.plan.id, needs: p.needs, value: p.value }));
}

/** Winning now is worth what it pays, and is always preferred to waiting for something bigger. */
function winOption(g: Game, seat: number, rest: Rated[]): Rated {
  let value = 1;
  if (g.cfg.rules.minFan) {
    const self = g.phase === 'act', p = g.players[seat];
    const f = self ? winScore(g, seat, p.drawn!, true) : winScore(g, seat, g.offer!.tile, false, g.offer!.robbing);
    value = payments((f?.total ?? 0) + p.flowers.length, 0, self ? undefined : 1)[0];
  }
  return { choice: { t: 'win' }, value: Math.max(value, ...rest.map((r) => r.value + 0.01)), needs: 0, useful: [], usefulCount: 0, risk: 0 };
}

/** Rates the choices of the player whose turn it is. */
export function analyzeTurn(g: Game): Analysis {
  const v = viewOf(g, g.turn), acts = turnActions(g), scoring = v.rules.minFan > 0;
  const options = rate(v);
  const h = v.hand, m = v.melds.length, sh = v.rules.shapes;
  for (const a of acts) {
    if (a.t === 'win') options.push(winOption(g, g.turn, options));
    if (a.t === 'kong') {
      const added = v.melds.some((x) => x.type === 'pung' && x.tile === a.tile);
      const nh = h.slice(); nh[a.tile] = added ? h[a.tile] - 1 : 0;
      const melds: Meld[] = added ? v.melds.map((x) => (x.tile === a.tile && x.type === 'pung' ? { ...x, type: 'kong' } : x)) : [...v.melds, { type: 'kong', tile: a.tile, concealed: true }];
      const nv: View = { ...v, hand: nh, melds };
      // The replacement tile is an extra draw
      const n = needs(nh, melds.length, sh), useful = usefulTiles(nh, melds.length, sh, n), u = unseenOf(v, useful);
      options.push({ choice: a, value: waiting(nv) * (1 + 0.5 * Math.min(0.6, u / v.unseenTotal)), needs: n, useful, usefulCount: u, risk: 0 });
    }
  }
  options.sort((a, b) => b.value - a.value);
  return { unit: scoring ? 'chips' : 'win', options, best: options[0], shape: closestShape(h, m, sh).shape, plans: plansFor(v, h) };
}

/** Rates claiming the tile on offer against letting it pass. */
export function analyzeClaim(g: Game, seat: number, claims: Claim[]): Analysis {
  const v = viewOf(g, seat), tile = g.offer!.tile, sh = v.rules.shapes, scoring = v.rules.minFan > 0;
  const n0 = needs(v.hand, v.melds.length, sh), u0 = usefulTiles(v.hand, v.melds.length, sh, n0);
  const options: Rated[] = [];
  for (const c of claims) {
    if (c.t === 'win') continue;
    if (c.t === 'pass') {
      const p = scoring ? ratePlans(v, v.hand.slice())[0] : undefined;
      options.push({ choice: c, value: waiting(v), needs: p ? p.needs : n0, useful: p ? p.useful : u0, usefulCount: unseenOf(v, p ? p.useful : u0), risk: 0, plan: p && { id: p.plan.id, needs: p.needs } });
      continue;
    }
    const meld: Meld = c.t === 'chow' ? { type: 'chow', tile: c.tile } : { type: c.t, tile };
    const h = v.hand.slice(), own = meldTiles(meld); own.splice(own.indexOf(tile), 1);
    for (const t of own) h[t]--;
    const nv: View = { ...v, hand: h, melds: [...v.melds, meld] };
    if (c.t === 'kong') {
      const n = needs(h, nv.melds.length, sh), useful = usefulTiles(h, nv.melds.length, sh, n), u = unseenOf(v, useful);
      options.push({ choice: c, value: waiting(nv) * (1 + 0.5 * Math.min(0.6, u / v.unseenTotal)), needs: n, useful, usefulCount: u, risk: 0 });
    } else {
      const b = rate(nv, 4)[0];
      options.push({ ...b, choice: c, then: (b.choice as { tile: Tile }).tile });
    }
  }
  if (claims.some((c) => c.t === 'win')) options.push(winOption(g, seat, options));
  options.sort((a, b) => b.value - a.value);
  return { unit: scoring ? 'chips' : 'win', options, best: options[0], shape: closestShape(v.hand, v.melds.length, sh).shape, plans: plansFor(v, v.hand.slice()) };
}

export const coachPolicy = (): Policy => ({
  turn: (g) => analyzeTurn(g).best.choice as TurnAction,
  claim: (g, s, c) => analyzeClaim(g, s, c).best.choice as Claim,
});
