/** The three opponents. */
import type { Tile } from '../engine/tiles.ts';
import { KINDS, isHonor, isTerminal } from '../engine/tiles.ts';
import type { Claim, Game, TurnAction } from '../engine/game.ts';
import { act, claim, offers, turnActions } from '../engine/game.ts';
import { needs, usefulTiles } from '../engine/needs.ts';
import { rng } from '../engine/rng.ts';
import type { View } from './view.ts';
import { viewOf } from './view.ts';
import { TUNE, planDiscard, planValue } from './plans.ts';

export type BotLevel = 'gentle' | 'steady';

/** Keep the hand as close to winning as possible, then keep the most useful tiles alive. */
export function efficientDiscard(v: View): { tile: Tile; needs: number; useful: number } {
  const h = v.hand, m = v.melds.length, sh = v.rules.shapes;
  let best = { tile: -1, needs: 99, useful: -1, tie: -1 };
  for (let t = 0; t < KINDS; t++) {
    if (!h[t]) continue;
    h[t]--;
    const n = needs(h, m, sh);
    if (n <= best.needs) {
      let u = 0;
      for (const x of usefulTiles(h, m, sh, n)) u += v.unseen[x];
      const tie = isHonor(t) ? 2 : isTerminal(t) ? 1 : 0;
      if (n < best.needs || u > best.useful || (u === best.useful && tie > best.tie)) best = { tile: t, needs: n, useful: u, tie };
    }
    h[t]++;
  }
  return best;
}

export function botTurn(g: Game, level: BotLevel): TurnAction {
  const acts = turnActions(g), r = rng(g.cfg.seed ^ (g.steps * 2654435761))();
  if (acts.some((a) => a.t === 'win')) return { t: 'win' };
  const v = viewOf(g, g.turn);
  const strict = v.rules.minFan > 0;
  for (const a of acts) if (a.t === 'kong') {
    const now = needs(v.hand, v.melds.length, v.rules.shapes);
    const added = v.melds.some((m) => m.type === 'pung' && m.tile === a.tile);
    const h = v.hand.slice(); h[a.tile] = 0;
    if (added || needs(h, v.melds.length + 1, v.rules.shapes) <= now) return a;
  }
  if (level === 'gentle' && r < 0.25) {
    // A beginner-like slip: any tile that is not part of the obvious shape
    const loose = acts.filter((a): a is { t: 'discard'; tile: Tile } => a.t === 'discard' && v.hand[a.tile] === 1);
    if (loose.length) return loose[Math.floor(r * 4 * loose.length)];
  }
  return { t: 'discard', tile: strict ? planDiscard(v).tile : efficientDiscard(v).tile };
}

export function botClaim(g: Game, seat: number, claims: Claim[], level: BotLevel): Claim {
  if (claims.some((c) => c.t === 'win')) return { t: 'win' };
  const tile = g.offer!.tile, v = viewOf(g, seat);
  const r = rng(g.cfg.seed ^ (g.steps * 40503 + seat * 977))();
  if (level === 'gentle' && r < 0.35) return { t: 'pass' };
  const m = v.melds.length, sh = v.rules.shapes;
  const strict = v.rules.minFan > 0;
  const now = strict ? planValue(v) * TUNE.claim : -needs(v.hand, m, sh);
  let best: Claim = { t: 'pass' }, bestV = now;
  for (const c of claims) {
    if (c.t === 'pass' || c.t === 'win') continue;
    const h = v.hand.slice();
    if (c.t === 'chow') { for (let i = 0; i < 3; i++) if (c.tile + i !== tile) h[c.tile + i]--; } else h[tile] -= c.t === 'kong' ? 3 : 2;
    const nv: View = { ...v, hand: h, melds: [...v.melds, { type: c.t, tile: c.t === 'chow' ? c.tile : tile }] };
    let val: number;
    if (c.t === 'kong') val = strict ? planValue(nv) : -needs(h, m + 1, sh) + 0.5;
    else val = strict ? planDiscard(nv).value : -efficientDiscard(nv).needs;
    if (val > bestV) { bestV = val; best = c; }
  }
  return best;
}

export interface Policy { turn(g: Game): TurnAction; claim(g: Game, seat: number, claims: Claim[]): Claim; }
export const botPolicy = (level: BotLevel): Policy => ({ turn: (g) => botTurn(g, level), claim: (g, s, c) => botClaim(g, s, c, level) });

/** Plays a hand to the end with one policy per seat. */
export function playOut(g: Game, policies: Policy[]): Game {
  while (g.phase !== 'over') {
    if (g.phase === 'act') act(g, policies[g.turn].turn(g));
    else {
      const ch: Partial<Record<number, Claim>> = {};
      for (const o of offers(g)) ch[o.seat] = policies[o.seat].claim(g, o.seat, o.claims);
      claim(g, ch);
    }
  }
  return g;
}
