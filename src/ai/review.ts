/** Collects the learner's decisions and turns a practice session into numbers and advice. */
import type { Counts, Meld, Tile } from '../engine/tiles.ts';
import type { GameConfig, Result } from '../engine/game.ts';
import { newGame } from '../engine/game.ts';
import { needs } from '../engine/needs.ts';
import type { T } from '../content/i18n.ts';
import { L } from '../content/i18n.ts';
import type { BotLevel, Policy } from './bots.ts';
import { botPolicy, playOut } from './bots.ts';
import type { Analysis, Choice, Rated } from './coach.ts';
import { coachPolicy, sameChoice } from './coach.ts';

export type Mistake = 'missedWin' | 'stepBack' | 'narrow' | 'claimSlow' | 'claimMissed' | 'danger' | 'goal' | 'kong';
export type Phase = 'early' | 'middle' | 'late';
export interface Decision {
  hand: number;
  left: number;
  phase: Phase;
  tiles: Counts;
  melds: Meld[];
  drawn: Tile | null;
  /** For claims: the tile on offer and who threw it. */
  offer?: Tile;
  from?: number;
  unit: Analysis['unit'];
  chosen: Rated;
  best: Rated;
  options: Rated[];
  /** Win chance (or chips) given up. */
  loss: number;
  good: boolean;
  mistake?: Mistake;
  analysis: Analysis;
}
export const phaseOf = (left: number): Phase => (left > 56 ? 'early' : left > 28 ? 'middle' : 'late');
/**
 * Losses this small are within the coach's own margin and count as good play: half a chip, or one point of
 * win chance. When the hand is nearly hopeless the allowance shrinks with it, or every choice would pass.
 */
export const allowance = (a: Analysis) => (a.unit === 'chips' ? 0.5 : Math.max(0.001, Math.min(0.01, a.best.value * 0.1)));

export function judge(a: Analysis, choice: Choice, ctx: Pick<Decision, 'hand' | 'left' | 'tiles' | 'melds' | 'drawn' | 'offer' | 'from'>): Decision {
  const chosen = a.options.find((o) => sameChoice(o.choice, choice)) ?? a.options[a.options.length - 1], best = a.best;
  const loss = Math.max(0, best.value - chosen.value), good = loss <= allowance(a) || chosen === best;
  let mistake: Mistake | undefined;
  if (!good) {
    const b = best.choice.t, c = chosen.choice.t;
    if (b === 'win') mistake = 'missedWin';
    else if (b === 'kong' || c === 'kong') mistake = 'kong';
    else if (c === 'chow' || c === 'pung') mistake = 'claimSlow';
    else if (b === 'chow' || b === 'pung') mistake = 'claimMissed';
    else if (chosen.risk > best.risk + 0.04 && chosen.needs === best.needs && chosen.usefulCount >= best.usefulCount * 0.8) mistake = 'danger';
    else if (a.unit === 'chips' && chosen.plan && best.plan && chosen.plan.id !== best.plan.id) mistake = 'goal';
    else mistake = chosen.needs > best.needs ? 'stepBack' : 'narrow';
  }
  return { ...ctx, phase: phaseOf(ctx.left), unit: a.unit, chosen, best, options: a.options, loss, good, mistake, analysis: a };
}

export const MISTAKES: Record<Mistake, { name: T; advice: T; lesson: string }> = {
  missedWin: { name: L('Missed wins', '漏和'), advice: L('You had a complete hand and did not take it. Before every discard, check whether your 14 tiles already make four sets and a pair.', '牌已经成了却没有和。每次打牌前，先检查 14 张是否已成四副一将。'), lesson: 'winning' },
  stepBack: { name: L('Breaking useful shapes', '拆了有用的牌'), advice: L('Some discards took you further from winning. Mark your finished sets and partial sets first, then choose from what is left over.', '有些打法让你离和牌更远。先认出已成的副子和搭子，再从剩下的牌里挑。'), lesson: 'choosing' },
  narrow: { name: L('Keeping too few helpful tiles', '进张留得太少'), advice: L('You stayed just as close, but with fewer tiles that help. Compare partial sets by counting: two-sided 8, closed or edge 4, pair 2.', '没有退步，但进张变少了。比较搭子时数一数：两面 8 张，坎张、边张 4 张，对子 2 张。'), lesson: 'choosing' },
  claimSlow: { name: L('Claiming too eagerly', '吃碰过急'), advice: L('Some claims left you worse off than passing. Take a tile only if it brings you closer and what remains is still flexible.', '有些吃碰反而不如放过。只有确实更接近和牌、余下的牌仍然灵活时才动手。'), lesson: 'claims' },
  claimMissed: { name: L('Passing on good claims', '错过该吃碰的牌'), advice: L('You let useful tiles go. When a claim finishes a set that is hard to complete, such as a closed or edge shape, it is usually worth taking.', '你放过了有用的牌。能补上坎张、边张这类难成的副子时，通常值得动手。'), lesson: 'claims' },
  danger: { name: L('Risky discards', '打出危险牌'), advice: L('You threw tiles that were more likely to be won on when a safer one would have served as well. Late in a hand, check how many copies are already visible.', '明明有同样好用而更安全的牌，却打了危险牌。后期要看清每种牌已经出现了几张。'), lesson: 'safety' },
  goal: { name: L('Losing sight of a scoring goal', '偏离番种目标'), advice: L('Your discards weakened the most promising way to reach 8 {fan}. Settle on one goal early and keep the tiles it needs.', '你的打法削弱了最有希望够 8 {fan}的路线。尽早定下目标，留住所需的牌。'), lesson: 'minimum' },
  kong: { name: L('Kong decisions', '杠牌的取舍'), advice: L('A {kong} gives you an extra draw but fixes four tiles. Declare it when those tiles are not needed for runs.', '{kong}能多摸一张，但会固定四张牌。这些牌不需要用来组顺子时再开。'), lesson: 'claims' },
};

export interface HandSummary { cfg: GameConfig; result: Result; coach: Result; readyYou: number | null; readyCoach: number | null; }
export interface Report {
  hands: HandSummary[];
  unit: Analysis['unit'];
  decisions: number;
  good: number;
  accuracy: number;
  /** Average loss per decision, in win-chance points or chips. */
  avgLoss: number;
  byMistake: { id: Mistake; count: number; loss: number }[];
  byPhase: Record<Phase, { n: number; good: number; loss: number }>;
  byKind: Record<'discard' | 'claim', { n: number; good: number }>;
  /** Average number of helpful tiles left after a discard, yours against the best. */
  helpful: { you: number; best: number; n: number };
  you: { wins: number; dealtIn: number; chips: number };
  coach: { wins: number; dealtIn: number; chips: number };
  /** Most expensive decisions first. */
  worst: Decision[];
}

/** Replays a deal with the coach in the learner's seat. Also reports the turn on which it became ready. */
export function coachReplay(cfg: GameConfig, level: BotLevel): { result: Result; ready: number | null } {
  const c = coachPolicy(), bot = botPolicy(level);
  let ready: number | null = null, turns = 0;
  const watch: Policy = {
    turn: (g) => { turns++; const a = c.turn(g); if (ready === null && a.t === 'discard') { const h = g.players[0].hand.slice(); h[a.tile]--; if (needs(h, g.players[0].melds.length, cfg.rules.shapes) === 1) ready = turns; } return a; },
    claim: c.claim,
  };
  const g = playOut(newGame(cfg), [watch, bot, bot, bot]);
  return { result: g.result!, ready };
}

const tally = (rs: Result[]) => ({ wins: rs.filter((r) => r.winner === 0).length, dealtIn: rs.filter((r) => r.loser === 0).length, chips: rs.reduce((a, r) => a + r.chips[0], 0) });
export function report(hands: HandSummary[], ds: Decision[]): Report {
  const unit = ds[0]?.unit ?? 'win', good = ds.filter((d) => d.good).length;
  const by = new Map<Mistake, { count: number; loss: number }>();
  for (const d of ds) if (d.mistake) { const x = by.get(d.mistake) ?? { count: 0, loss: 0 }; x.count++; x.loss += d.loss; by.set(d.mistake, x); }
  const part = (f: (d: Decision) => boolean) => { const x = ds.filter(f); return { n: x.length, good: x.filter((d) => d.good).length, loss: x.length ? x.reduce((a, d) => a + d.loss, 0) / x.length : 0 }; };
  // Only discards that keep the same distance can be compared by tile count
  const same = ds.filter((d) => d.chosen.choice.t === 'discard' && d.best.choice.t === 'discard' && d.chosen.needs === d.best.needs && d.best.needs > 0);
  const mean = (f: (d: Decision) => number) => (same.length ? same.reduce((a, d) => a + f(d), 0) / same.length : 0);
  return {
    helpful: { you: mean((d) => d.chosen.usefulCount), best: mean((d) => d.best.usefulCount), n: same.length },
    hands, unit, decisions: ds.length, good, accuracy: ds.length ? good / ds.length : 1,
    avgLoss: ds.length ? ds.reduce((a, d) => a + d.loss, 0) / ds.length : 0,
    byMistake: [...by].map(([id, x]) => ({ id, ...x })).sort((a, b) => b.loss - a.loss),
    byPhase: { early: part((d) => d.phase === 'early'), middle: part((d) => d.phase === 'middle'), late: part((d) => d.phase === 'late') },
    byKind: { discard: part((d) => d.offer === undefined), claim: part((d) => d.offer !== undefined) },
    you: tally(hands.map((h) => h.result)), coach: tally(hands.map((h) => h.coach)),
    worst: ds.filter((d) => !d.good).sort((a, b) => b.loss - a.loss).slice(0, 5),
  };
}
