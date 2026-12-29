/**
 * Runs a hand between the learner (seat 0) and three bots. A hand is saved as its set-up plus the
 * learner's choices, because bots depend only on the seed, so it can be resumed or reviewed later.
 */
import type { Claim, Game, GameConfig, TurnAction } from '../engine/game.ts';
import { act, claim, newGame, offers, tilesLeft } from '../engine/game.ts';
import { needs } from '../engine/needs.ts';
import type { BotLevel } from './bots.ts';
import { botClaim, botTurn } from './bots.ts';
import type { Choice } from './coach.ts';
import { analyzeClaim, analyzeTurn } from './coach.ts';
import type { Decision, HandSummary } from './review.ts';
import { coachReplay, judge } from './review.ts';

export interface SavedHand { cfg: GameConfig; level: BotLevel; moves: Choice[]; }
export type Waiting = { k: 'turn' } | { k: 'claim'; claims: Claim[] } | null;

/** What the learner has to decide now, or null while a bot is to move or the hand is over. */
export function waitingFor(g: Game): Waiting {
  if (g.phase === 'act') return g.turn === 0 ? { k: 'turn' } : null;
  if (g.phase === 'claim') { const mine = offers(g).find((o) => o.seat === 0); return mine ? { k: 'claim', claims: mine.claims } : null; }
  return null;
}
/** One step of the game. `mine` is required exactly when waitingFor() is not null. */
export function step(g: Game, level: BotLevel, mine?: Choice) {
  if (g.phase === 'act') return act(g, g.turn === 0 ? (mine as TurnAction) : botTurn(g, level));
  const choices: Partial<Record<number, Claim>> = {};
  for (const o of offers(g)) choices[o.seat] = o.seat === 0 ? (mine as Claim) : botClaim(g, o.seat, o.claims, level);
  claim(g, choices);
}
/** Rebuilds a saved hand up to the learner's next decision. */
export function resume(h: SavedHand): Game {
  const g = newGame(h.cfg);
  let i = 0;
  while (g.phase !== 'over') {
    if (waitingFor(g)) { if (i >= h.moves.length) break; step(g, h.level, h.moves[i++]); } else step(g, h.level);
  }
  return g;
}

/** Replays a finished hand, comparing every choice with the coach's. */
export function reviewHand(h: SavedHand, index: number): { summary: HandSummary; decisions: Decision[] } {
  const g = newGame(h.cfg), decisions: Decision[] = [];
  let i = 0, turns = 0, ready: number | null = null;
  while (g.phase !== 'over') {
    const w = waitingFor(g);
    if (!w) { step(g, h.level); continue; }
    const c = h.moves[i++];
    if (!c) break;
    const me = g.players[0], ctx = { hand: index, left: tilesLeft(g), tiles: me.hand.slice(), melds: me.melds.map((m) => ({ ...m })), drawn: me.drawn, offer: w.k === 'claim' ? g.offer!.tile : undefined, from: w.k === 'claim' ? g.offer!.seat : undefined };
    decisions.push(judge(w.k === 'turn' ? analyzeTurn(g) : analyzeClaim(g, 0, w.claims), c, ctx));
    if (w.k === 'turn') turns++;
    step(g, h.level, c);
    if (ready === null && w.k === 'turn' && c.t === 'discard' && needs(me.hand, me.melds.length, h.cfg.rules.shapes) === 1) ready = turns;
  }
  const coach = coachReplay(h.cfg, h.level);
  return { summary: { cfg: h.cfg, result: g.result!, coach: coach.result, readyYou: ready, readyCoach: coach.ready }, decisions };
}
