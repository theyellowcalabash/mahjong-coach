import type { Choice } from '../src/ai/coach.ts';
import { analyzeClaim, analyzeTurn, coachPolicy } from '../src/ai/coach.ts';
import type { SavedHand } from '../src/ai/match.ts';
import { step, waitingFor } from '../src/ai/match.ts';
import { botPolicy } from '../src/ai/bots.ts';
import type { Claim, Game, Rig, Rules } from '../src/engine/game.ts';
import { RULES_BASIC, newGame } from '../src/engine/game.ts';
import { ALL_SHAPES } from '../src/engine/needs.ts';
import { rng } from '../src/engine/rng.ts';

export const OPEN: Rules = { ...RULES_BASIC, shapes: ALL_SHAPES };
export type Player = (g: Game, claims?: Claim[]) => Choice;
const coach = coachPolicy(), gentle = botPolicy('gentle');
export const asCoach: Player = (g, cl) => (cl ? coach.claim(g, 0, cl) : coach.turn(g));
export const asGentle: Player = (g, cl) => (cl ? gentle.claim(g, 0, cl) : gentle.turn(g));
export const random = (seed: number): Player => { const r = rng(seed); return (g, cl) => { const o = (cl ? analyzeClaim(g, 0, cl) : analyzeTurn(g)).options; return o[Math.floor(r() * o.length)].choice; }; };
export function play(seed: number, rules: Rules, who: Player, rig?: Rig): { h: SavedHand; g: Game } {
  const h: SavedHand = { cfg: { seed, rules, dealer: seed % 4, roundWind: 0, rig }, level: 'steady', moves: [] }, g = newGame(h.cfg);
  while (g.phase !== 'over') { const w = waitingFor(g); if (w) { const c = who(g, w.k === 'claim' ? w.claims : undefined); h.moves.push(c); step(g, 'steady', c); } else step(g, 'steady'); }
  return { h, g };
}
