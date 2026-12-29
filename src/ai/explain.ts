/** Puts the coach's ratings into words, in both languages. */
import type { Counts, Tile } from '../engine/tiles.ts';
import { isTerminal, suitOf } from '../engine/tiles.ts';
import type { T } from '../content/i18n.ts';
import { L, tk, tks } from '../content/i18n.ts';
import type { Analysis, Rated } from './coach.ts';

export type Role = 'loneHonor' | 'loneTerminal' | 'loneNumber' | 'edge' | 'closed' | 'twoSided' | 'pair' | 'triplet';
/** How a tile sits in the hand. */
export function roleOf(h: Counts, t: Tile): Role {
  if (h[t] >= 3) return 'triplet';
  if (h[t] === 2) return 'pair';
  if (t >= 27) return 'loneHonor';
  const has = (d: number) => t + d >= 0 && t + d < 27 && suitOf(t + d) === suitOf(t) && h[t + d] > 0;
  if (has(1) || has(-1)) {
    const lo = has(1) ? t : t - 1;
    return lo % 9 === 0 || lo % 9 === 7 ? 'edge' : 'twoSided';
  }
  if (has(2) || has(-2)) return 'closed';
  return isTerminal(t) ? 'loneTerminal' : 'loneNumber';
}
const ROLE_HINT: Record<Role, T> = {
  loneHonor: L('Look at your {honor|s}. One of them has no partner and cannot join a run.', '看看你的{honor}：有一张没有同伴，也不能成顺子。'),
  loneTerminal: L('Look at the ends of the suits. A 1 or 9 on its own has few ways to connect.', '看看各花色的两头：孤立的一或九很难搭上别的牌。'),
  loneNumber: L('One number tile has no neighbours within two steps. Which is it?', '有一张序数牌左右两步之内都没有邻居，是哪张？'),
  edge: L('One of your partial sets can only be completed on one side. Is it worth keeping?', '你有一组搭子只能靠一边来成副，值得留吗？'),
  closed: L('One of your partial sets waits for a single number in the middle. Compare it with the others.', '你有一组搭子只等中间一张，和其他搭子比一比。'),
  twoSided: L('You have more partial sets than you need. Count how many tiles help each one, then break the weakest.', '你的搭子已经多于需要，数一数各组的进张，拆掉最差的。'),
  pair: L('Count your pairs. You may have one more than this hand can use.', '数一数对子，可能多了一对。'),
  triplet: L('Even a finished triplet can be worth breaking. Check whether part of it does more elsewhere.', '已成的刻子有时也值得拆，看看其中的牌用在别处是否更好。'),
};
const ROLE_WHY: Record<Role, T> = {
  loneHonor: L('It is a single {honor}, so it can only grow into a pair or triplet.', '它是单张{honor}，只能成对或成刻。'),
  loneTerminal: L('It is an unconnected 1 or 9, the hardest number tile to use.', '它是孤立的一或九，是最难利用的序数牌。'),
  loneNumber: L('It has no neighbours in your hand.', '它在手里没有邻近的牌。'),
  edge: L('It belongs to an edge shape that only one number can complete.', '它属于边张搭子，只有一种牌能补上。'),
  closed: L('It belongs to a gap shape that only one number can complete.', '它属于坎张搭子，只有一种牌能补上。'),
  twoSided: L('Your other shapes already cover what you need.', '其他搭子已经够用。'),
  pair: L('You have a pair to spare.', '你有多余的对子。'),
  triplet: L('The rest of the hand uses the remaining copies better.', '余下的牌在别处更有用。'),
};
const SHAPE_NOTE: Partial<Record<Analysis['shape'], T>> = {
  pairs: L('This hand is closest to {sevenPairs}, so pairs matter more than runs.', '这手牌最接近{sevenPairs}，对子比顺子重要。'),
  orphans: L('This hand is closest to {thirteenOrphans}. Keep 1s, 9s and {honor|s}.', '这手牌最接近{thirteenOrphans}，留住一、九和{honor}。'),
  unconnected: L('This hand is closest to {shisanbukao}. Keep single tiles that fit 147-258-369.', '这手牌最接近{shisanbukao}，留住符合 147、258、369 的单张。'),
  knitted: L('This hand is closest to {knittedStraight}. Keep the nine knitted numbers.', '这手牌最接近{knittedStraight}，留住九张组合龙的牌。'),
};
const join = (...ts: (T | undefined)[]): T => { const x = ts.filter((t): t is T => !!t); return { en: x.map((t) => t.en).join(' '), zh: x.map((t) => t.zh).join('') }; };

/** A nudge that does not name the tile. */
export function hint(a: Analysis, hand: Counts): T {
  const c = a.best.choice, claimTurn = a.options.some((o) => o.choice.t === 'pass');
  if (c.t === 'win') return L('Look again: is something already complete?', '再仔细看看：牌是不是已经成了？');
  if (claimTurn) {
    return c.t === 'pass'
      ? L('Count the tiles you still need before and after taking it. Does it really bring you closer, and what do you give up?', '数一数要牌前后各差几张：真的更近了吗？又放弃了什么？')
      : L('This tile would finish something you need. Compare that with waiting to draw it yourself.', '这张牌能补上你需要的部分，和自己等着摸比较一下。');
  }
  if (c.t === 'kong') return L('You have four of a kind to work with. A {kong} gives you an extra draw.', '你有四张相同的牌，开{kong}可以多摸一张。');
  const role = ROLE_HINT[roleOf(hand, (c as { tile: Tile }).tile)];
  if (a.unit === 'chips' && a.best.plan) {
    const p = a.best.plan;
    return join({ en: `Your hand leans towards {${p.id}}. Which tile does it not need?`, zh: `这手牌适合往{${p.id}}发展，哪张牌用不上？` }, role);
  }
  return a.best.needs > 1 && SHAPE_NOTE[a.shape] ? SHAPE_NOTE[a.shape]! : role;
}

export const pct = (x: number) => (x > 0 && x < 0.001 ? '<0.1%' : `${x < 0.0995 && x > 0 ? (x * 100).toFixed(1) : Math.round(x * 100)}%`);
export const chips = (x: number) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1);
/** Whole chips won or lost. */
export const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
export const worth = (x: number, unit: Analysis['unit']) => (unit === 'win' ? pct(x) : chips(x));

function toGo(o: Rated): T {
  const n = o.needs;
  if (n === 0) return L('complete', '已成和');
  if (n === 1) return L('{ting}', '{ting}');
  return { en: `${n} tiles away`, zh: `还差 ${n} 张` };
}
export { toGo };

/** Why the best choice is best, compared with what the learner did or else with the runner-up. */
export function why(a: Analysis, hand: Counts, chosen?: Rated): T {
  const b = a.best, c = b.choice, next = chosen ?? a.options[1];
  if (c.t === 'win') return L('The hand is complete. Take the win.', '牌已经成了，直接{hu}。');
  const goal: T | undefined = a.unit === 'chips' && b.plan ? { en: `Aim for {${b.plan.id}}, ${b.plan.needs === 1 ? 'one tile away' : `${b.plan.needs} tiles away`}.`, zh: `目标是{${b.plan.id}}，还差 ${b.plan.needs} 张。` } : undefined;
  const list = b.useful.length > 9 ? { en: `${b.useful.length} kinds of tile help, ${b.usefulCount} copies in all.`, zh: `有 ${b.useful.length} 种进张，共 ${b.usefulCount} 张。` } : { en: `${b.needs === 1 ? 'You win on' : 'These help'}: ${tks(b.useful)}, ${b.usefulCount} left.`, zh: `${b.needs === 1 ? '可和' : '进张'}：${tks(b.useful)}，剩 ${b.usefulCount} 张。` };
  if (c.t === 'pass') {
    const alt = chosen ?? a.options.find((o) => o.choice.t !== 'pass')!;
    const reason = alt.needs < b.needs
      ? a.unit === 'chips' ? L('Taking it is quicker, but the exposed set leaves fewer ways to reach 8 {fan}.', '动手虽然更快，但{fulu}之后更难凑够 8 {fan}。') : L('Taking it finishes a set, but what is left afterwards is weaker than waiting.', '动手能成一副，但剩下的牌反而不如等待。')
      : L('Taking it would not bring you closer.', '动手并不会更接近和牌。');
    return join(reason, goal, list);
  }
  if (c.t === 'chow' || c.t === 'pung') {
    const pass = a.options.find((o) => o.choice.t === 'pass')!;
    const step: T = b.needs < pass.needs ? { en: `It takes you from ${pass.needs} tiles away to ${b.needs === 1 ? '{ting}' : b.needs}.`, zh: `从还差 ${pass.needs} 张变为${b.needs === 1 ? '{ting}' : `还差 ${b.needs} 张`}。` } : L('It improves the shape of your hand.', '它改善了手牌的形状。');
    return join(step, goal, b.then !== undefined ? { en: `Then throw ${tk(b.then)}.`, zh: `之后打${tk(b.then)}。` } : undefined, list);
  }
  if (c.t === 'kong') return join(L('It keeps your hand intact and gives you an extra draw.', '不影响手牌结构，还能多摸一张。'), goal);
  const t = (c as { tile: Tile }).tile;
  let cmp: T | undefined;
  if (next && next.choice.t === 'discard') {
    const nt = next.choice.tile;
    if (goal && next.plan && b.plan && next.plan.id !== b.plan.id && next.plan.needs >= b.plan.needs) cmp = { en: `After ${tk(nt)} the best goal left is {${next.plan.id}}, ${next.plan.needs === 1 ? 'one tile' : `${next.plan.needs} tiles`} away.`, zh: `打${tk(nt)}之后，最好的目标只剩{${next.plan.id}}，还差 ${next.plan.needs} 张。` };
    else if (next.needs > b.needs) cmp = { en: `Throwing ${tk(nt)} instead would set you back a tile.`, zh: `如果打${tk(nt)}，就会退一步。` };
    else if (next.needs === b.needs && next.usefulCount < b.usefulCount) cmp = { en: `Throwing ${tk(nt)} would leave only ${next.usefulCount}.`, zh: `如果打${tk(nt)}，只剩 ${next.usefulCount} 张进张。` };
    else if (next.risk > b.risk + 0.02) cmp = { en: `${tk(nt)} is just as useful to throw but more likely to be won on (${pct(next.risk)} against ${pct(b.risk)}).`, zh: `打${tk(nt)}效果相近，但更容易点炮（${pct(next.risk)}对${pct(b.risk)}）。` };
    else if (next.usefulCount > b.usefulCount) cmp = { en: `${tk(nt)} leaves more tiles now (${next.usefulCount}), but this keeps better shapes for later.`, zh: `打${tk(nt)}眼前进张更多（${next.usefulCount} 张），但这样打后续牌形更好。` };
  }
  return join(goal ?? (a.best.needs > 1 ? SHAPE_NOTE[a.shape] : undefined), goal || SHAPE_NOTE[a.shape] ? undefined : ROLE_WHY[roleOf(hand, t)], list, cmp);
}
