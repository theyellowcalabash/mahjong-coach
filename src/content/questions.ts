/**
 * Drill questions. Every drill draws from a pool made of hand-written rule questions and generators
 * that build a new question each time. Ids identify the content, so a drill can skip what the learner
 * has already seen.
 */
import type { Counts, Tile } from '../engine/tiles.ts';
import { KINDS, emptyCounts, isHonor, parse, suitOf, toCounts, toTiles } from '../engine/tiles.ts';
import { ALL_SHAPES, KNITTED, ORPHAN_TILES, PAIRS, STD, needs, needsOrphans, needsPairs, needsStd, needsUnconnected, usefulTiles, waits } from '../engine/needs.ts';
import type { FanId, FanResult } from '../engine/fan.ts';
import { FAN_VALUES, isNineGates, score } from '../engine/fan.ts';
import { payments } from '../engine/game.ts';
import type { Rng } from '../engine/rng.ts';
import { pick, randInt, rng, shuffle } from '../engine/rng.ts';
import { discardRisk } from '../ai/risk.ts';
import type { T } from './i18n.ts';
import { L, tileName, tk, tks, windName } from './i18n.ts';

export interface Option { text?: T; tiles?: Tile[]; }
export interface Question {
  id: string;
  prompt: T;
  /** Tiles laid out above the answers, in groups with optional captions. */
  show?: { tiles: Tile[]; cap?: T }[];
  /** choice: pick one. multi: pick every correct one. hand: tap a tile in the shown hand. */
  kind: 'choice' | 'multi' | 'hand';
  options: Option[];
  answer: number[];
  explain: T;
}
type Gen = (r: Rng) => Question | null;
export interface Pool { fixed: Question[]; gens: Gen[]; }

/* ---------- helpers ---------- */

const name = (t: Tile): T => ({ en: tileName(t, 'en'), zh: tileName(t, 'zh') });
/** Tile names follow the learner's language mode, so they are written as icons plus a name placeholder. */
const nameOpt = (t: Tile): Option => ({ text: { en: `@${t}`, zh: `@${t}` } });
const wind = (w: number): T => ({ en: windName(w, 'en'), zh: windName(w, 'zh') + '家' });
const fixedNo: Record<string, number> = {};
/** Hand-written question: the first option is correct; options are shuffled when asked. */
const q = (id: string, prompt: T, options: T[], explain: T, show?: string[]): Question =>
  ({ id: `${id}-${(fixedNo[id] = (fixedNo[id] ?? 0) + 1)}`, prompt, kind: 'choice', options: options.map((text) => ({ text })), answer: [0], explain, show: show?.map((g) => ({ tiles: parse(g) })) });
const YES = L('Yes', '是'), NO = L('No', '否');
const yesNo = (id: string, prompt: T, yes: boolean, explain: T, show?: Question['show']): Question =>
  ({ id, prompt, kind: 'choice', options: [{ text: YES }, { text: NO }], answer: [yes ? 0 : 1], explain, show });

export function shuffled(question: Question, r: Rng): Question {
  if (question.kind === 'hand' || question.options.length < 3) return question;
  const order = shuffle(r, question.options.map((_, i) => i));
  return { ...question, options: order.map((i) => question.options[i]), answer: question.answer.map((a) => order.indexOf(a)).sort((a, b) => a - b) };
}

const add = (c: Counts, ts: Tile[]) => { for (const t of ts) c[t]++; };
const legal = (c: Counts) => c.every((n) => n <= 4);
/** A random finished hand of four sets and a pair. */
function finished(r: Rng, runBias = 0.7, pool?: Tile[]): { groups: Tile[][]; counts: Counts } {
  for (;;) {
    const c = emptyCounts(), groups: Tile[][] = [];
    for (let i = 0; i < 4; i++) {
      if (r() < runBias) { const b = 9 * randInt(r, 3) + randInt(r, 7); groups.push([b, b + 1, b + 2]); }
      else { const t = pool ? pick(r, pool) : randInt(r, 34); groups.push([t, t, t]); }
    }
    const p = pool ? pick(r, pool) : randInt(r, 34);
    groups.push([p, p]);
    groups.forEach((g) => add(c, g));
    if (legal(c)) return { groups: groups.sort((a, b) => a[0] - b[0]), counts: c };
  }
}
const without = (c: Counts, t: Tile) => { const h = c.slice(); h[t]--; return h; };
const others = (r: Rng, not: Tile[], n: number, from?: Tile[]) => shuffle(r, (from ?? [...Array(KINDS).keys()]).filter((t) => !not.includes(t))).slice(0, n);
const listTiles = (ts: Tile[]): T => ({ en: tks(ts), zh: tks(ts) });

/* ---------- level 1 ---------- */

const nameTile: Gen = (r) => {
  const t = randInt(r, 34);
  const wrong = t < 27 ? [...new Set([((t % 9) + 1 + randInt(r, 7)) % 9 + 9 * suitOf(t), (t + 9) % 27, (t + 18) % 27])].filter((x) => x !== t).slice(0, 3) : others(r, [t], 3, [27, 28, 29, 30, 31, 32, 33]);
  return { id: 'name' + t, prompt: L('What is this tile called?', '这张牌叫什么？'), show: [{ tiles: [t] }], kind: 'choice', options: [t, ...wrong].map(nameOpt), answer: [0], explain: { en: `${tk(t)} is @${t}.`, zh: `${tk(t)}是@${t}。` } };
};
const findTile: Gen = (r) => {
  const t = randInt(r, 34);
  const wrong = t < 27 ? [(t + 9) % 27, (t + 18) % 27, 9 * suitOf(t) + ((t % 9) + 2 + randInt(r, 5)) % 9] : others(r, [t], 3, [27, 28, 29, 30, 31, 32, 33]);
  if (new Set([t, ...wrong]).size < 4) return null;
  return { id: 'find' + t, prompt: { en: `Which one is @${t}?`, zh: `哪一张是@${t}？` }, kind: 'choice', options: [t, ...wrong].map((x) => ({ tiles: [x] })), answer: [0], explain: { en: `@${t} looks like this: ${tk(t)}.`, zh: `@${t}是${tk(t)}。` } };
};
const oddSuit: Gen = (r) => {
  const s = randInt(r, 3), odd = pick(r, [(s + 1) % 3, (s + 2) % 3]) * 9 + randInt(r, 9);
  const same = shuffle(r, [0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 3).map((x) => x + 9 * s);
  return { id: `odd${odd}-${same.join()}`, prompt: L('Which tile belongs to a different suit?', '哪一张和其他牌花色不同？'), kind: 'choice', options: [odd, ...same].map((x) => ({ tiles: [x] })), answer: [0], explain: { en: `${tk(odd)} is @${odd}. The others share a suit.`, zh: `${tk(odd)}是@${odd}，其余三张同花色。` } };
};

const setKind: Gen = (r) => {
  const mode = randInt(r, 5); let ts: Tile[], ans: number, why: T;
  const b = 9 * randInt(r, 3) + randInt(r, 7);
  if (mode === 0) { ts = [b, b + 1, b + 2]; ans = 0; why = L('Three consecutive numbers in one suit: a {run}.', '同一花色三张相连，是{run}。'); }
  else if (mode === 1) { const t = randInt(r, 34); ts = [t, t, t]; ans = 1; why = L('Three identical tiles: a {triplet}.', '三张相同，是{triplet}。'); }
  else if (mode === 2) { const s = shuffle(r, [0, 1, 2]), k = randInt(r, 7); ts = [s[0] * 9 + k, s[1] * 9 + k + 1, s[2] * 9 + k + 2]; ans = 2; why = L('The numbers follow on, but the suits differ. A {run} stays in one suit.', '序数虽然相连，但花色不同。{run}必须同一花色。'); }
  else if (mode === 3) { const w = shuffle(r, [27, 28, 29, 30]).slice(0, 3).sort((x, y) => x - y); ts = w; ans = 2; why = L('{^honor|s} have no order, so they cannot form a {run}.', '{honor}没有次序，不能组成{run}。'); }
  else { const g = 9 * randInt(r, 3), k = randInt(r, 5); ts = [g + k, g + k + 1, g + k + 3]; ans = 2; why = L('There is a gap. A {run} needs three numbers in a row.', '中间有缺口，{run}必须三张连续。'); }
  return { id: 'set' + ts.join(), prompt: L('What do these three tiles make?', '这三张牌组成什么？'), show: [{ tiles: ts }], kind: 'choice', options: [{ text: L('A {run}', '{run}') }, { text: L('A {triplet}', '{triplet}') }, { text: L('Not a set', '不成副') }], answer: [ans], explain: why };
};
const completeSet: Gen = (r) => {
  const b = 9 * randInt(r, 3), kind = randInt(r, 3);
  let have: Tile[], ok: Tile[];
  if (kind === 0) { const k = 1 + randInt(r, 6); have = [b + k, b + k + 1]; ok = [b + k - 1, b + k + 2]; }
  else if (kind === 1) { const k = randInt(r, 7); have = [b + k, b + k + 2]; ok = [b + k + 1]; }
  else { have = [b, b + 1]; ok = [b + 2]; if (r() < 0.5) { have = [b + 7, b + 8]; ok = [b + 6]; } }
  const near = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((x) => x + b).filter((x) => !ok.includes(x) && !have.includes(x) && Math.abs(x - have[0]) < 5);
  const opts = [...ok, ...shuffle(r, near).slice(0, 4 - ok.length)];
  return { id: 'comp' + have.join(), prompt: L('Which tiles turn this pair of tiles into a {run}? Pick every one that works.', '哪些牌能把这两张补成{run}？选出所有答案。'), show: [{ tiles: have }], kind: 'multi', options: opts.map((x) => ({ tiles: [x] })), answer: ok.map((_, i) => i), explain: { en: `${tks(have)} needs ${ok.map(tk).join(' or ')}.`, zh: `${tks(have)}需要${ok.map(tk).join('或')}。` } };
};
const isWinning: Gen = (r) => {
  const f = finished(r), yes = r() < 0.5; let c = f.counts;
  if (!yes) {
    c = c.slice(); const out = pick(r, toTiles(c)); c[out]--;
    const near = out < 27 ? [out - 1, out + 1, out + 2].filter((x) => x >= 0 && x < 27 && suitOf(x) === suitOf(out)) : others(r, [out], 2);
    c[pick(r, near)]++;
    if (!legal(c) || needs(c, 0, STD) === 0) return null;
  }
  const why = yes
    ? { en: `Yes: ${f.groups.map(tks).join(' / ')}.`, zh: `是：${f.groups.map(tks).join(' / ')}。` }
    : L('No. However you split it, four sets and a pair do not come out. It is one tile short.', '不是。怎么拆都凑不成四副一将，还差一张。');
  return yesNo('win' + toTiles(c).join(), L('Is this a winning hand (four sets and a pair)?', '这手牌是否成和（四副一将）？'), yes, why, [{ tiles: toTiles(c) }]);
};

const nextSeat: Gen = (r) => {
  const w = randInt(r, 4), dealt = randInt(r, 2);
  if (dealt) return { id: 'seatN' + w, prompt: { en: `${windName(w, 'en')} just threw a tile and nobody wants it. Who draws next?`, zh: `${windName(w, 'zh')}家刚打出一张牌，没有人要。接下来谁摸牌？` }, kind: 'choice', options: [(w + 1) % 4, w, (w + 2) % 4, (w + 3) % 4].map((x) => ({ text: wind(x) })), answer: [0], explain: { en: `Turns go East, South, West, North, so ${windName((w + 1) % 4, 'en')} is next.`, zh: `行牌顺序是东、南、西、北，所以轮到${windName((w + 1) % 4, 'zh')}家。` } };
  const p = (w + 1 + randInt(r, 2)) % 4;
  return { id: `seatP${w}${p}`, prompt: { en: `${windName(w, 'en')} throws a tile and ${windName(p, 'en')} claims it with a {pung}. After ${windName(p, 'en')} discards, who is next?`, zh: `${windName(w, 'zh')}家打出一张，${windName(p, 'zh')}家{pung}了。${windName(p, 'zh')}家打牌之后，轮到谁？` }, kind: 'choice', options: [(p + 1) % 4, (w + 1) % 4, w, p].filter((x, i, a) => a.indexOf(x) === i).map((x) => ({ text: wind(x) })), answer: [0], explain: { en: `Play continues from whoever claimed, so ${windName((p + 1) % 4, 'en')} is next. Seats in between are skipped.`, zh: `从动手的那一家继续，所以轮到${windName((p + 1) % 4, 'zh')}家，中间的人被跳过。` } };
};
const nextDealer: Gen = (r) => {
  const you = randInt(r, 4);
  return { id: 'deal' + you, prompt: { en: `Your seat is ${windName(you, 'en')} this hand. What is your seat wind in the next hand?`, zh: `这一盘你坐${windName(you, 'zh')}位，下一盘你的门风是什么？` }, kind: 'choice', options: [(you + 3) % 4, you, (you + 1) % 4, (you + 2) % 4].map((x) => ({ text: wind(x) })), answer: [0], explain: { en: `The {dealer} passes to the right, so everyone moves one step back: ${windName(you, 'en')} becomes ${windName((you + 3) % 4, 'en')}.`, zh: `{dealer}轮给下家，各人门风依次变化：${windName(you, 'zh')}变为${windName((you + 3) % 4, 'zh')}。` } };
};

const seatOf: Gen = (r) => {
  const you = randInt(r, 4), d = 1 + randInt(r, 3);
  const where = [L('on your right', '右手边（下家）'), L('across from you', '对面（对家）'), L('on your left', '左手边（上家）')][d - 1];
  return { id: `rel${you}${d}`, prompt: { en: `You sit ${windName(you, 'en')}. Who sits ${where.en}?`, zh: `你坐${windName(you, 'zh')}位，坐在你${where.zh}的是谁？` }, kind: 'choice', options: [d, ...[1, 2, 3].filter((x) => x !== d)].map((x) => ({ text: wind((you + x) % 4) })), answer: [0], explain: { en: `Going to the right from ${windName(you, 'en')}: ${[1, 2, 3].map((x) => windName((you + x) % 4, 'en')).join(', ')}.`, zh: `从${windName(you, 'zh')}家往右依次是${[1, 2, 3].map((x) => windName((you + x) % 4, 'zh')).join('、')}。` } };
};
const drawsLeft: Gen = (r) => {
  const n = 5 + randInt(r, 70), a = Math.floor(n / 4);
  const opts = [a, a + 4, Math.max(0, a - 3) === a ? a + 2 : Math.max(0, a - 3), n].filter((x, i, y) => y.indexOf(x) === i);
  return { id: 'dl' + n, prompt: { en: `The {wall} has ${n} tiles left. If nobody claims anything, about how many more draws will you get?`, zh: `{wall}还剩 ${n} 张。如果没有人吃碰，你大约还能摸几次？` }, kind: 'choice', options: opts.map((x) => ({ text: L(String(x), String(x)) })), answer: [0], explain: { en: `Four players share the wall: ${n} ÷ 4 is about ${a}.`, zh: `四家轮流摸牌，${n} ÷ 4 约为 ${a}。` } };
};
const wallCount: Gen = (r) => {
  const k = 4 + randInt(r, 60), left = 83 - k;
  return { id: 'wc' + k, prompt: { en: `A 136-tile game starts: 13 tiles each, plus the {dealer}’s first draw. After ${k} more draws, how many tiles are left in the {wall}?`, zh: `用 136 张牌开局，每人 13 张，{dealer}多摸一张。之后又摸了 ${k} 次，{wall}还剩几张？` }, kind: 'choice', options: [left, left + 4, left - 1, left + 13].map((x) => ({ text: L(String(x), String(x)) })), answer: [0], explain: { en: `136 − 52 − 1 = 83 after the deal, then 83 − ${k} = ${left}.`, zh: `开局后剩 136 − 52 − 1 = 83 张，再减 ${k} 得 ${left} 张。` } };
};

const canClaim: Gen = (r) => {
  const t = randInt(r, 27), left = r() < 0.5, h: Tile[] = [];
  const kind = randInt(r, 4), k = t % 9;
  if (kind === 1 || kind === 2) h.push(t, t); if (kind === 3 && r() < 0.5) h.push(t, t, t);
  if (kind === 0 || kind === 2) { const opts = [[-2, -1], [-1, 1], [1, 2]].filter(([a, b]) => k + a >= 0 && k + b <= 8); h.push(...pick(r, opts).map((x) => t + x)); }
  while (h.length < 7) { const x = randInt(r, 34); if (h.filter((y) => y === x).length < 2 && (suitOf(x) !== suitOf(t) || x > 26)) h.push(x); }
  const c = toCounts(h), pung = c[t] >= 2, kong = c[t] >= 3;
  const chow = left && [[-2, -1], [-1, 1], [1, 2]].some(([a, b]) => k + a >= 0 && k + b <= 8 && c[t + a] && c[t + b]);
  const couldChow = [[-2, -1], [-1, 1], [1, 2]].some(([a, b]) => k + a >= 0 && k + b <= 8 && c[t + a] && c[t + b]);
  const options = [L('{^chow}', '{chow}'), L('{^pung}', '{pung}'), L('{^kong}', '{kong}'), L('Nothing', '都不能')];
  const answer = [chow && 0, pung && 1, kong && 2].filter((x): x is number => x !== false);
  if (!answer.length) answer.push(3);
  const from = left ? L('the {shangjia}', '{shangjia}') : L('the player on your right', '下家');
  const why: string[] = [], whyZ: string[] = [];
  if (couldChow && !left) { why.push('You have the tiles for a run, but a {chow} is only allowed from the {shangjia}.'); whyZ.push('手里有搭子，但只能{chow}{shangjia}打出的牌。'); }
  if (chow) { why.push('It completes a run and comes from your left, so you may {chow}.'); whyZ.push('能成顺子，又是{shangjia}打出的，可以{chow}。'); }
  if (kong) { why.push('With three copies you may {pung} or {kong}.'); whyZ.push('手里有三张，可以{pung}也可以{kong}。'); } else if (pung) { why.push('You hold a pair, so you may {pung} from anyone.'); whyZ.push('手里有一对，任何一家打出的都可以{pung}。'); }
  if (answer[0] === 3 && !couldChow) { why.push('Nothing in your hand combines with it.'); whyZ.push('手里没有能和它组合的牌。'); }
  return { id: `claim${t}${left ? 'L' : 'R'}${toTiles(c).join()}`, prompt: { en: `${from.en.replace('the', 'The')} throws ${tk(t)}. What may you do? Pick every option that applies.`, zh: `${from.zh}打出${tk(t)}，你可以做什么？选出所有答案。` }, show: [{ tiles: [t], cap: L('Discard', '打出的牌') }, { tiles: toTiles(c), cap: L('Part of your hand', '你的部分手牌') }], kind: 'multi', options: options.map((text) => ({ text })), answer, explain: { en: why.join(' '), zh: whyZ.join('') } };
};
const priority: Gen = (r) => {
  const w = randInt(r, 4), a = (w + 1) % 4, b = (w + 2) % 4, c = (w + 3) % 4;
  const cases: [string, number, T, T][] = [
    ['cp', b, { en: `${windName(a, 'en')} wants to {chow} it. ${windName(b, 'en')} wants to {pung} it.`, zh: `${windName(a, 'zh')}家想{chow}，${windName(b, 'zh')}家想{pung}。` }, L('A {pung} beats a {chow}.', '{pung}优先于{chow}。')],
    ['cw', c, { en: `${windName(a, 'en')} wants to {chow} it. ${windName(c, 'en')} can win with it.`, zh: `${windName(a, 'zh')}家想{chow}，${windName(c, 'zh')}家可以{hu}。` }, L('A win beats every other claim.', '和牌优先于其他一切。')],
    ['pw', c, { en: `${windName(b, 'en')} wants to {pung} it. ${windName(c, 'en')} can win with it.`, zh: `${windName(b, 'zh')}家想{pung}，${windName(c, 'zh')}家可以{hu}。` }, L('A win beats every other claim.', '和牌优先于其他一切。')],
    ['ww', a, { en: `${windName(a, 'en')} and ${windName(c, 'en')} can both win with it.`, zh: `${windName(a, 'zh')}家和${windName(c, 'zh')}家都可以{hu}。` }, L('Only one player wins: the one whose turn would come first after the discarder.', '只能一家和牌：按行牌顺序，离打牌者最近的一家。')],
    ['ck', b, { en: `${windName(a, 'en')} wants to {chow} it. ${windName(b, 'en')} wants to {kong} it.`, zh: `${windName(a, 'zh')}家想{chow}，${windName(b, 'zh')}家想{kong}。` }, L('A {kong} ranks with a {pung}, above a {chow}.', '{kong}与{pung}同级，优先于{chow}。')],
  ];
  const [id, who, text, why] = pick(r, cases);
  return { id: `prio${id}${w}`, prompt: { en: `${windName(w, 'en')} throws a tile. ${text.en} Who gets it?`, zh: `${windName(w, 'zh')}家打出一张牌。${text.zh}这张牌归谁？` }, kind: 'choice', options: [who, ...[0, 1, 2, 3].filter((x) => x !== who && x !== w)].map((x) => ({ text: wind(x) })), answer: [0], explain: why };
};

function readyHand(r: Rng, shapes = STD, minWaits = 1): { c: Counts; w: Tile[] } | null {
  const f = finished(r, 0.8), c = without(f.counts, pick(r, toTiles(f.counts)));
  const w = waits(c, 0, shapes);
  return w.length >= minWaits ? { c, w } : null;
}
const findWaits: Gen = (r) => {
  const h = readyHand(r); if (!h || h.w.length > 4) return null;
  const near = new Set<Tile>();
  for (const t of h.w) for (const d of [-3, -2, -1, 1, 2, 3]) if (t < 27 && t + d >= 0 && t + d < 27 && suitOf(t + d) === suitOf(t)) near.add(t + d);
  for (const t of toTiles(h.c)) near.add(t);
  const opts = [...h.w, ...others(r, h.w, Math.max(2, 6 - h.w.length), [...near])];
  return { id: 'wait' + toTiles(h.c).join(), prompt: L('This hand is {ting}. Which tiles win? Pick every one.', '这手牌已{ting}，和哪些牌？选出所有答案。'), show: [{ tiles: toTiles(h.c) }], kind: 'multi', options: opts.map((t) => ({ tiles: [t] })), answer: h.w.map((_, i) => i), explain: { en: `It wins on ${h.w.map(tk).join(' ')}.`, zh: `和${h.w.map(tk).join(' ')}。` } };
};
const isReady: Gen = (r) => {
  const f = finished(r, 0.75), c = without(f.counts, pick(r, toTiles(f.counts)));
  if (r() < 0.5) { const o = pick(r, toTiles(c)); c[o]--; c[pick(r, others(r, [o], 3))]++; }
  if (!legal(c)) return null;
  const w = waits(c, 0, STD), n = needs(c, 0, STD);
  if (n > 2) return null;
  return yesNo('rdy' + toTiles(c).join(), L('Is this hand {ting}, one tile from four sets and a pair?', '这手牌是否已{ting}，只差一张就成四副一将？'), w.length > 0, w.length ? { en: `Yes. It wins on ${w.map(tk).join(' ')}.`, zh: `是，和${w.map(tk).join(' ')}。` } : L('Not yet. It still needs two more tiles.', '还没有，还差两张。'), [{ tiles: toTiles(c) }]);
};
const countLeft: Gen = (r) => {
  const h = readyHand(r); if (!h || h.w.length > 3) return null;
  const seen = shuffle(r, [...h.w, ...h.w, ...others(r, h.w, 4)]).slice(0, 6);
  const vis = toCounts(seen);
  if (h.c.some((n, t) => n + vis[t] > 4)) return null;
  const left = h.w.reduce((a, t) => a + 4 - h.c[t] - vis[t], 0);
  const opts = [left, ...shuffle(r, [left - 2, left - 1, left + 1, left + 2, h.w.length * 4].filter((x) => x >= 0 && x !== left)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3)];
  return { id: 'left' + toTiles(h.c).join() + seen.join(), prompt: { en: `This hand wins on ${h.w.map(tk).join(' ')}. How many winning tiles could still be out there?`, zh: `这手牌和${h.w.map(tk).join(' ')}，最多还剩几张可以和？` }, show: [{ tiles: toTiles(h.c), cap: L('Your hand', '手牌') }, { tiles: seen, cap: L('Already on the table', '桌面已出现') }], kind: 'choice', options: opts.map((x) => ({ text: L(String(x), String(x)) })), answer: [0], explain: { en: h.w.map((t) => `${tk(t)}: 4 − ${h.c[t]} in hand − ${vis[t]} on the table = ${4 - h.c[t] - vis[t]}`).join('; ') + `. Total ${left}.`, zh: h.w.map((t) => `${tk(t)}：4 − 手中 ${h.c[t]} − 桌面 ${vis[t]} = ${4 - h.c[t] - vis[t]}`).join('；') + `。共 ${left} 张。` } };
};

const PARTIALS: { mk: (r: Rng) => Tile[]; n: number; why: T }[] = [
  { mk: (r) => { const b = 9 * randInt(r, 3) + 1 + randInt(r, 6); return [b, b + 1]; }, n: 8, why: L('Two-sided: 8 tiles.', '两面搭子：8 张。') },
  { mk: (r) => { const b = 9 * randInt(r, 3) + randInt(r, 7); return [b, b + 2]; }, n: 4, why: L('Closed gap: 4 tiles.', '坎张搭子：4 张。') },
  { mk: (r) => { const b = 9 * randInt(r, 3); return r() < 0.5 ? [b, b + 1] : [b + 7, b + 8]; }, n: 4, why: L('Edge: 4 tiles.', '边张搭子：4 张。') },
  { mk: (r) => { const t = randInt(r, 34); return [t, t]; }, n: 2, why: L('Pair: 2 tiles to make a triplet.', '对子：2 张可成刻子。') },
];
const compareShapes: Gen = (r) => {
  const ps = [PARTIALS[0], ...shuffle(r, PARTIALS.slice(1)).slice(0, 2)].map((p) => ({ p, ts: p.mk(r) }));
  return { id: 'cmp' + ps.map((x) => x.ts.join()).join('|'), prompt: L('Which two tiles have the most ways to become a set?', '哪一组搭子能成副的进张最多？'), kind: 'choice', options: ps.map((x) => ({ tiles: x.ts })), answer: [0], explain: { en: ps.map((x) => `${tks(x.ts)} ${x.p.why.en}`).join(' '), zh: ps.map((x) => `${tks(x.ts)} ${x.p.why.zh}`).join('') } };
};
function rateDiscards(c: Counts, shapes: number, seen: Counts = emptyCounts()) {
  const out: { t: Tile; n: number; u: number; ts: Tile[] }[] = [];
  for (let t = 0; t < KINDS; t++) {
    if (!c[t]) continue;
    c[t]--;
    const n = needs(c, 0, shapes), ts = usefulTiles(c, 0, shapes, n);
    c[t]++;
    out.push({ t, n, ts, u: ts.reduce((a, x) => a + 4 - c[x] - seen[x], 0) });
  }
  return out.sort((a, b) => a.n - b.n || b.u - a.u);
}
const bestDiscard: Gen = (r) => {
  const f = finished(r, 0.85), c = f.counts, k = 2 + randInt(r, 2);
  for (let i = 0; i < k; i++) { c[pick(r, toTiles(c))]--; c[randInt(r, 34)]++; }
  if (!legal(c)) return null;
  const rated = rateDiscards(c, STD), best = rated[0], ok = rated.filter((x) => x.n === best.n && x.u === best.u), next = rated.find((x) => x.n > best.n || x.u < best.u);
  if (best.n < 1 || best.n > 2 || ok.length > 2 || !next || (next.n === best.n && best.u - next.u < 3)) return null;
  const hand = toTiles(c);
  return { id: 'disc' + hand.join(), prompt: L('You hold 14 tiles and must throw one. Tap the best discard.', '手中 14 张，要打出一张。点选最好的打法。'), show: [{ tiles: hand }], kind: 'hand', options: hand.map((t) => ({ tiles: [t] })), answer: hand.map((t, i) => (ok.some((x) => x.t === t) ? i : -1)).filter((i) => i >= 0), explain: { en: `Throw ${ok.map((x) => tk(x.t)).join(' or ')}. ${best.n === 1 ? 'You are then {ting} on' : 'Then these tiles help'}: ${tks(best.ts)}, ${best.u} in all. The next best choice, ${tk(next.t)}, ${next.n > best.n ? 'takes you a step back' : `leaves ${next.u}`}.`, zh: `打${ok.map((x) => tk(x.t)).join('或')}，${best.n === 1 ? '即可{ting}，和' : '之后的进张有'}${tks(best.ts)}，共 ${best.u} 张。次选${tk(next.t)}${next.n > best.n ? '会退一步' : `只有 ${next.u} 张`}。` } };
};

/* ---------- level 2: seven pairs ---------- */

function pairsHand(r: Rng, pairs: number, size = 13): Counts {
  const ks = shuffle(r, [...Array(34).keys()]), c = emptyCounts();
  for (let i = 0; i < pairs; i++) c[ks[i]] = 2;
  for (let i = pairs, n = pairs * 2; n < size; i++, n++) c[ks[i]] = 1;
  return c;
}
const pairsAway: Gen = (r) => {
  const p = 3 + randInt(r, 4), c = pairsHand(r, p), n = needsPairs(c);
  return { id: 'pa' + toTiles(c).join(), prompt: L('How many more tiles does this hand need for {sevenPairs}?', '这手牌离{sevenPairs}还差几张？'), show: [{ tiles: toTiles(c) }], kind: 'choice', options: [n, ...[1, 2, 3, 4, 5].filter((x) => x !== n).slice(0, 3)].map((x) => ({ text: L(String(x), String(x)) })), answer: [0], explain: { en: `It has ${p} pairs, so it needs 7 − ${p} = ${n}.`, zh: `已有 ${p} 个对子，还差 7 − ${p} = ${n} 张。` } };
};
const pairsOrSets: Gen = (r) => {
  const usePairs = r() < 0.5; let c: Counts;
  if (usePairs) c = pairsHand(r, 5); else { c = finished(r, 0.9).counts; for (let i = 0; i < 2; i++) { c[pick(r, toTiles(c))]--; c[randInt(r, 34)]++; } c[pick(r, toTiles(c))]--; }
  if (!legal(c)) return null;
  const a = needsStd(c, 0), b = needsPairs(c); if (Math.abs(a - b) < 1 || (usePairs !== (b < a))) return null;
  return { id: 'ps' + toTiles(c).join(), prompt: L('Which goal is this hand closer to?', '这手牌更接近哪一种和牌？'), show: [{ tiles: toTiles(c) }], kind: 'choice', options: [{ text: L('{sevenPairs}', '{sevenPairs}') }, { text: L('Four sets and a pair', '四副一将') }], answer: [b < a ? 0 : 1], explain: { en: `{sevenPairs} needs ${b} more. Four sets and a pair needs ${a}.`, zh: `{sevenPairs}还差 ${b} 张，四副一将还差 ${a} 张。` } };
};
const pairsWait: Gen = (r) => {
  const c = pairsHand(r, 6), w = toTiles(c).find((t) => c[t] === 1)!;
  const std = waits(c, 0, STD | PAIRS); if (std.length !== 1) return null;
  return { id: 'pw' + toTiles(c).join(), prompt: L('This hand is {ting} for {sevenPairs}. Which tile wins?', '这手牌已{ting}，做{sevenPairs}，和哪一张？'), show: [{ tiles: toTiles(c) }], kind: 'choice', options: [w, ...others(r, [w], 3, toTiles(c).filter((t, i, a) => a.indexOf(t) === i))].map((t) => ({ tiles: [t] })), answer: [0], explain: { en: `Six pairs are done. ${tk(w)} is the only single tile.`, zh: `已有六对，只有${tk(w)}是单张。` } };
};
const pairsDiscard: Gen = (r) => {
  const c = pairsHand(r, 5, 14), seen = emptyCounts();
  const singles = toTiles(c).filter((t) => c[t] === 1); if (singles.length !== 4) return null;
  const dead = pick(r, singles); seen[dead] = 3;
  if (needsStd(c, 0) <= 2) return null;
  const hand = toTiles(c);
  return { id: 'pd' + hand.join() + dead, prompt: { en: `You are going for {sevenPairs}. Three ${tk(dead)} are already on the table. Tap your discard.`, zh: `你在做{sevenPairs}，桌面已出现三张${tk(dead)}。点选要打的牌。` }, show: [{ tiles: hand }], kind: 'hand', options: hand.map((t) => ({ tiles: [t] })), answer: [hand.indexOf(dead)], explain: { en: `No ${tk(dead)} is left to pair up, so it is useless. Keep the five pairs and the other singles.`, zh: `${tk(dead)}已经没有剩余，不可能成对。保留五个对子和其他单张。` } };
};

/* ---------- level 3: thirteen orphans ---------- */

const orphanMissing: Gen = (r) => {
  const miss = pick(r, ORPHAN_TILES), dup = pick(r, ORPHAN_TILES.filter((t) => t !== miss));
  const h = [...ORPHAN_TILES.filter((t) => t !== miss), dup].sort((a, b) => a - b);
  return { id: `om${miss}-${dup}`, prompt: L('This hand is {ting} for {thirteenOrphans}. Which tile wins?', '这手牌已{ting}，做{thirteenOrphans}，和哪一张？'), show: [{ tiles: h }], kind: 'choice', options: [miss, dup, ...others(r, [miss, dup], 2, ORPHAN_TILES)].map((t) => ({ tiles: [t] })), answer: [0], explain: { en: `${tk(dup)} is already the pair. Only ${tk(miss)} is missing.`, zh: `${tk(dup)}已经成对，只缺${tk(miss)}。` } };
};
const orphanBelongs: Gen = (r) => {
  const bad = 9 * randInt(r, 3) + 1 + randInt(r, 7), good = shuffle(r, ORPHAN_TILES.slice()).slice(0, 3);
  return { id: `ob${bad}-${good.join()}`, prompt: L('Which tile can never be part of {thirteenOrphans}?', '哪一张不可能出现在{thirteenOrphans}里？'), kind: 'choice', options: [bad, ...good].map((t) => ({ tiles: [t] })), answer: [0], explain: { en: `Only 1s, 9s and {honor|s} belong. ${tk(bad)} is a middle number.`, zh: `只能用一、九和{honor}，${tk(bad)}是中间张。` } };
};
const orphanCount: Gen = (r) => {
  const k = 6 + randInt(r, 7), c = emptyCounts(); shuffle(r, ORPHAN_TILES.slice()).slice(0, k).forEach((t) => c[t]++);
  let n = k; while (n < 13) { const t = r() < 0.2 ? pick(r, ORPHAN_TILES.filter((x) => c[x])) : 9 * randInt(r, 3) + 1 + randInt(r, 7); if (c[t] < 2) { c[t]++; n++; } }
  const need = needsOrphans(c), opts = [need, need + 1, need - 1, need + 2].filter((x) => x > 0);
  return { id: 'oc' + toTiles(c).join(), prompt: L('How many more tiles does this hand need for {thirteenOrphans}?', '这手牌离{thirteenOrphans}还差几张？'), show: [{ tiles: toTiles(c) }], kind: 'choice', options: opts.map((x) => ({ text: L(String(x), String(x)) })), answer: [0], explain: { en: `It has ${k} of the 13 kinds ${14 - k - need ? 'and a pair among them' : 'and no pair among them'}. 14 − ${k}${14 - k - need ? ' − 1' : ''} = ${need}.`, zh: `十三种里有 ${k} 种，${14 - k - need ? '其中有对子' : '没有对子'}。14 − ${k}${14 - k - need ? ' − 1' : ''} = ${need}。` } };
};
const orphanDead: Gen = (r) => {
  const c = emptyCounts(), ks = shuffle(r, ORPHAN_TILES.slice()), k = 10; ks.slice(0, k).forEach((t) => c[t]++);
  while (c.reduce((a, b) => a + b, 0) < 13) { const t = 9 * randInt(r, 3) + 1 + randInt(r, 7); if (!c[t]) c[t]++; }
  const dead = r() < 0.5, x = dead ? ks[10] : ks[0], n = dead ? 4 : 3;
  return yesNo('od' + toTiles(c).join() + x, { en: `${n === 4 ? 'All four' : 'Three'} ${tk(x)} are on the table. Can this hand still become {thirteenOrphans}?`, zh: `桌面已出现${n === 4 ? '四' : '三'}张${tk(x)}，这手牌还能做成{thirteenOrphans}吗？` }, !dead, dead ? { en: `No. You need one ${tk(x)} and none are left.`, zh: `不能。你还缺${tk(x)}，但已经一张不剩。` } : { en: `Yes. You already hold ${tk(x)}. The kinds you are missing are still available.`, zh: `能。${tk(x)}你手里已经有了，所缺的牌仍有剩余。` }, [{ tiles: toTiles(c) }]);
};

/* ---------- level 4: nine gates ---------- */

const NINE = [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8];
const nineMissing: Gen = (r) => {
  const o = 9 * randInt(r, 3), i = randInt(r, 13), miss = o + NINE[i], h = NINE.filter((_, j) => j !== i).map((x) => x + o);
  return { id: 'nm' + miss, prompt: L('One tile is missing from 1112345678999. Which?', '1112345678999 还缺一张，是哪张？'), show: [{ tiles: h }], kind: 'choice', options: [miss, ...others(r, [miss], 3, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((x) => x + o))].map((t) => ({ tiles: [t] })), answer: [0], explain: { en: `The pattern has three 1s, three 9s and one of each number between. ${tk(miss)} is missing.`, zh: `牌型是三张一、三张九，中间各一张。缺${tk(miss)}。` } };
};
const nineIs: Gen = (r) => {
  const o = 9 * randInt(r, 3), yes = r() < 0.4, h = NINE.slice();
  if (!yes) { h.splice(randInt(r, 13), 1); h.push(randInt(r, 9)); }
  const c = toCounts(h.map((x) => x + o)); if (!legal(c)) return null;
  const ok = isNineGates(c); if (ok !== yes) return null;
  const w = waits(c, 0, STD);
  return yesNo('ni' + toTiles(c).join(), L('Is this the {nineGates} pattern?', '这是{nineGates}的牌型吗？'), yes, yes ? L('Yes: three 1s, three 9s, one of everything else. All nine numbers win.', '是：三张一、三张九，其余各一张，九种牌都能和。') : { en: `No. The counts are off, and it ${w.length ? `wins only on ${w.map(tk).join(' ')}` : 'is not even {ting}'}.`, zh: `不是，张数对不上，${w.length ? `只能和${w.map(tk).join(' ')}` : '甚至还没有{ting}'}。` }, [{ tiles: toTiles(c) }]);
};
const nineSplit: Gen = (r) => {
  const o = 9 * randInt(r, 3), x = randInt(r, 9), c = toCounts([...NINE, x].map((y) => y + o));
  for (let p = 0; p < 9; p++) {
    if (c[o + p] < 2) continue;
    const rest = without(without(c, o + p), o + p); if (rest.some((n) => n < 0) || needsRestZero(rest)) continue;
    const pairsWrong = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((y) => y !== p && (c[o + y] < 2 || needsRestZero(without(without(c, o + y), o + y))));
    return { id: `ns${o + x}`, prompt: { en: `You hold {nineGates} and win on ${tk(o + x)}. Which tile ends up as the pair?`, zh: `你听{nineGates}，和了${tk(o + x)}，哪张牌作将？` }, show: [{ tiles: toTiles(c) }], kind: 'choice', options: [o + p, ...shuffle(r, pairsWrong).slice(0, 3).map((y) => o + y)].map((t) => ({ tiles: [t, t] })), answer: [0], explain: { en: `With ${tk(o + p)} as the pair, the other twelve tiles split into four sets.`, zh: `以${tk(o + p)}作将，其余十二张正好分成四副。` } };
  }
  return null;
};
/** True when twelve tiles do not split into four sets. */
function needsRestZero(c: Counts): boolean {
  const go = (h: Counts, t: number): boolean => {
    while (t < KINDS && !h[t]) t++;
    if (t >= KINDS) return true;
    if (h[t] >= 3) { h[t] -= 3; const ok = go(h, t); h[t] += 3; if (ok) return true; }
    if (t < 27 && t % 9 < 7 && h[t + 1] && h[t + 2]) { h[t]--; h[t + 1]--; h[t + 2]--; const ok = go(h, t); h[t]++; h[t + 1]++; h[t + 2]++; if (ok) return true; }
    return false;
  };
  return !go(c.slice(), 0);
}
const nineFlush: Gen = (r) => {
  const o = 9 * randInt(r, 3), h = NINE.slice(); h.splice(randInt(r, 13), 1); h.push(randInt(r, 9));
  const c = toCounts(h.map((x) => x + o)); if (!legal(c) || isNineGates(c)) return null;
  const w = waits(c, 0, STD); if (!w.length || w.length > 6) return null;
  const opts = [...w, ...others(r, w, Math.min(3, 9 - w.length), [0, 1, 2, 3, 4, 5, 6, 7, 8].map((x) => x + o))];
  return { id: 'nf' + toTiles(c).join(), prompt: L('A one-suit hand, but not {nineGates}. Which tiles win? Pick every one.', '同花色但不是{nineGates}，和哪些牌？选出所有答案。'), show: [{ tiles: toTiles(c) }], kind: 'multi', options: opts.map((t) => ({ tiles: [t] })), answer: w.map((_, i) => i), explain: { en: `It wins on ${w.map(tk).join(' ')}. One-suit hands can be split many ways, so check each number in turn.`, zh: `和${w.map(tk).join(' ')}。清一色拆法很多，逐个数字检查最稳妥。` } };
};

/* ---------- level 5: unconnected ---------- */

const HON7 = [27, 28, 29, 30, 31, 32, 33];
const knitPool = (r: Rng) => { const p = pick(r, KNITTED); return { p, all: [...p, ...HON7] }; };
const knitValid: Gen = (r) => {
  const { all, p } = knitPool(r), h = shuffle(r, all.slice()).slice(0, 14), mode = randInt(r, 4);
  let why = L('Yes. Each suit keeps to its own group, and nothing repeats.', '是。三种花色各守一组，而且没有重复。');
  if (mode === 1) { const i = h.findIndex((t) => t < 27); const t = h[i]; h[i] = h[(i + 1) % 14]; if (h[i] >= 34 || t === h[i]) return null; why = { en: `No. ${tk(h[i])} appears twice, and every tile must be different.`, zh: `不是。${tk(h[i])}重复了，每张牌都必须不同。` }; }
  if (mode === 2) { const nums = h.filter((t) => t < 27), t = pick(r, nums), x = 9 * suitOf(t) + ((t % 9) + 1) % 9; if (h.includes(x)) return null; h[h.indexOf(t)] = x; why = { en: `No. ${tk(x)} breaks its suit’s group: the ${['Characters', 'Dots', 'Bamboo'][suitOf(x)]} here use ${p.filter((y) => suitOf(y) === suitOf(x)).map((y) => (y % 9) + 1).join('-')}.`, zh: `不是。${tk(x)}不在这种花色的组里，这里的${'万饼条'[suitOf(x)]}子应为 ${p.filter((y) => suitOf(y) === suitOf(x)).map((y) => (y % 9) + 1).join('')}。` }; }
  const c = toCounts(h), ok = needsUnconnected(c) === 0;
  if (ok !== (mode === 0 || mode === 3)) return null;
  return yesNo('kv' + toTiles(c).join(), L('Is this a winning {shisanbukao} hand?', '这手牌是否和{shisanbukao}？'), ok, why, [{ tiles: toTiles(c) }]);
};
const knitFits: Gen = (r) => {
  const { all, p } = knitPool(r), nums = shuffle(r, p.slice()), hold = [...nums.slice(0, 7), ...shuffle(r, HON7.slice()).slice(0, 5)];
  const groups = [0, 1, 2].map((s) => nums.slice(0, 7).filter((t) => suitOf(t) === s).length); if (Math.min(...groups) < 1) return null;
  const good = pick(r, all.filter((t) => !hold.includes(t))), bad = shuffle(r, [...Array(27).keys()].filter((t) => !p.includes(t))).slice(0, 2), dup = pick(r, hold);
  return { id: 'kf' + hold.slice().sort((a, b) => a - b).join() + good, prompt: L('Which tile helps this {shisanbukao} hand?', '哪一张对这手{shisanbukao}有用？'), show: [{ tiles: hold.sort((a, b) => a - b) }], kind: 'choice', options: [good, ...bad, dup].map((t) => ({ tiles: [t] })), answer: [0], explain: { en: `${tk(good)} fits the pattern and is new. ${tk(dup)} would repeat, and ${bad.map(tk).join(' and ')} break the 147-258-369 groups.`, zh: `${tk(good)}符合组合且不重复。${tk(dup)}会重复，${bad.map(tk).join('和')}不在 147、258、369 的组里。` } };
};
const knitValue: Gen = (r) => {
  const { p } = knitPool(r), kind = randInt(r, 3);
  const h = kind === 0 ? [...shuffle(r, p.slice()).slice(0, 7), ...HON7] : kind === 1 ? [...p, ...shuffle(r, HON7.slice()).slice(0, 5)] : [...shuffle(r, p.slice()).slice(0, 8), ...shuffle(r, HON7.slice()).slice(0, 6)];
  const c = toCounts(h);
  const opts = [L('{greaterHonorsKnitted}: 24', '{greaterHonorsKnitted}：24 番'), L('{lesserHonorsKnitted} + {knittedStraight}: 24', '{lesserHonorsKnitted}加{knittedStraight}：24 番'), L('{lesserHonorsKnitted}: 12', '{lesserHonorsKnitted}：12 番')];
  return { id: 'kn' + toTiles(c).join(), prompt: L('How does this winning hand score?', '这手和牌怎样计番？'), show: [{ tiles: toTiles(c) }], kind: 'choice', options: opts.map((text) => ({ text })), answer: [kind], explain: [L('All seven {honor|s} are here, so it is {greaterHonorsKnitted}.', '七种{honor}齐全，是{greaterHonorsKnitted}。'), L('All nine numbers are here, so {knittedStraight} is added.', '九张序数牌齐全，加计{knittedStraight}。'), L('One number and one {honor} are missing, so it is the plain version.', '序数牌缺一张，{honor}也缺一张，是普通的一种。')][kind] };
};
const knitAway: Gen = (r) => {
  const { all } = knitPool(r), k = 8 + randInt(r, 5), c = toCounts(shuffle(r, all.slice()).slice(0, k));
  while (c.reduce((a, b) => a + b, 0) < 13) { const t = randInt(r, 34); if (c[t] < 2) c[t]++; }
  const n = needsUnconnected(c); if (n < 1) return null;
  return { id: 'ka' + toTiles(c).join(), prompt: L('How many more tiles does this hand need for {shisanbukao}?', '这手牌离{shisanbukao}还差几张？'), show: [{ tiles: toTiles(c) }], kind: 'choice', options: [n, n + 1, n + 2, n > 1 ? n - 1 : n + 3].map((x) => ({ text: L(String(x), String(x)) })), answer: [0], explain: { en: `The best 147-258-369 fit plus the {honor|s} gives ${14 - n} usable tiles. 14 − ${14 - n} = ${n}.`, zh: `按最合适的 147、258、369 组合加上{honor}，有 ${14 - n} 张可用。14 − ${14 - n} = ${n}。` } };
};

/* ---------- betting ---------- */

const PATTERN_HANDS: [FanId, (r: Rng) => string | Tile[][]][] = [
  ['mixedTripleChow', (r) => { const k = randInt(r, 7); return [[0, 1, 2], [9, 10, 11], [18, 19, 20]].map((g) => g.map((x) => x + k)); }],
  ['mixedStraight', (r) => shuffle(r, [0, 1, 2]).map((s, i) => [0, 1, 2].map((x) => s * 9 + i * 3 + x))],
  ['pureStraight', (r) => { const s = randInt(r, 3) * 9; return [[0, 1, 2], [3, 4, 5], [6, 7, 8]].map((g) => g.map((x) => x + s)); }],
  ['pureShiftedChows', (r) => { const s = randInt(r, 3) * 9, d = 1 + randInt(r, 2), k = randInt(r, d === 1 ? 5 : 3); return [0, 1, 2].map((i) => [0, 1, 2].map((x) => s + k + i * d + x)); }],
  ['mixedShiftedChows', (r) => { const k = randInt(r, 5); return shuffle(r, [0, 1, 2]).map((s, i) => [0, 1, 2].map((x) => s * 9 + k + i + x)); }],
  ['triplePung', (r) => { const k = randInt(r, 9); return [k, 9 + k, 18 + k].map((t) => [t, t, t]); }],
  ['pureShiftedPungs', (r) => { const k = 9 * randInt(r, 3) + randInt(r, 7); return [k, k + 1, k + 2].map((t) => [t, t, t]); }],
  ['mixedShiftedPungs', (r) => { const k = randInt(r, 7); return shuffle(r, [0, 1, 2]).map((s, i) => { const t = s * 9 + k + i; return [t, t, t]; }); }],
  ['twoDragonPungs', (r) => shuffle(r, [31, 32, 33]).slice(0, 2).map((t) => [t, t, t])],
];
const WHOLE: [FanId, (r: Rng) => Tile[]][] = [
  ['halfFlush', (r) => { const s = 9 * randInt(r, 3); return [...Array(9).keys()].map((x) => x + s).concat(HON7); }],
  ['fullFlush', (r) => { const s = 9 * randInt(r, 3); return [...Array(9).keys()].map((x) => x + s); }],
  ['lowerFour', () => [0, 1, 2, 3, 9, 10, 11, 12, 18, 19, 20, 21]],
  ['upperFour', () => [5, 6, 7, 8, 14, 15, 16, 17, 23, 24, 25, 26]],
];
/** A finished hand restricted to some tiles. */
function fromPool(r: Rng, pool: Tile[], runs = 0.6): Tile[][] | null {
  const s = new Set(pool), out: Tile[][] = [], c = emptyCounts();
  for (let i = 0; i < 4; i++) { const t = pick(r, pool), run = t < 27 && t % 9 < 7 && s.has(t + 1) && s.has(t + 2) && r() < runs; out.push(run ? [t, t + 1, t + 2] : [t, t, t]); }
  const p = pick(r, pool); out.push([p, p]); out.forEach((g) => add(c, g));
  return legal(c) ? out : null;
}
function scored(groups: Tile[][], r: Rng, selfDraw = false): { c: Counts; win: Tile; f: FanResult } | null {
  const c = emptyCounts(); groups.forEach((g) => add(c, g)); if (!legal(c)) return null;
  const win = pick(r, toTiles(c)), f = score({ hand: c, melds: [], winTile: win, selfDraw, seatWind: 1, roundWind: 0 });
  return f && { c, win, f };
}
const lineText = (f: FanResult): T => ({ en: f.lines.map((l) => `{${l.id}} ${l.value * l.count}`).join(' + ') + ` = ${f.total}`, zh: f.lines.map((l) => `{${l.id}} ${l.value * l.count}`).join(' + ') + ` = ${f.total}` });

const spotPattern: Gen = (r) => {
  let id: FanId, groups: Tile[][] | null;
  if (r() < 0.65) {
    const [k, mk] = pick(r, PATTERN_HANDS), base = mk(r) as Tile[][]; id = k; groups = base.slice();
    while (groups.length < 4) groups.push(r() < 0.6 ? (() => { const b = 9 * randInt(r, 3) + randInt(r, 7); return [b, b + 1, b + 2]; })() : (() => { const t = randInt(r, 34); return [t, t, t]; })());
    const p = randInt(r, 34); groups.push([p, p]);
  } else { const [k, mk] = pick(r, WHOLE); id = k; groups = fromPool(r, mk(r)); }
  if (!groups) return null;
  const s = scored(groups, r); if (!s || s.f.lines[0].id !== id) return null;
  const pool = [...PATTERN_HANDS, ...WHOLE].map((x) => x[0]).filter((x) => !s.f.lines.some((l) => l.id === x));
  const wrong = shuffle(r, pool).slice(0, 3);
  const sorted = groups.slice().sort((a, b) => a.length === 2 ? 1 : b.length === 2 ? -1 : a[0] - b[0]);
  return { id: 'sp' + toTiles(s.c).join(), prompt: L('What is the main scoring pattern here?', '这手牌的主要番种是什么？'), show: sorted.map((g) => ({ tiles: g })), kind: 'choice', options: [id, ...wrong].map((x) => ({ text: { en: `{^${x}}`, zh: `{${x}}` } })), answer: [0], explain: { en: `{^${id}}, ${FAN_VALUES[id]} {fan}.`, zh: `{${id}}，计 ${FAN_VALUES[id]} {fan}。` } };
};
const addUp: Gen = (r) => {
  const base = r() < 0.8 ? (pick(r, PATTERN_HANDS)[1](r) as Tile[][]).slice() : [];
  while (base.length < 4) { const b = 9 * randInt(r, 3) + randInt(r, 7); base.push([b, b + 1, b + 2]); }
  const p = randInt(r, 34); base.push([p, p]);
  const s = scored(base, r); if (!s || s.f.lines.length < 2 || s.f.lines.length > 6 || s.f.total > 40) return null;
  const tot = s.f.total, last = s.f.lines.at(-1)!.value, opts = [tot, tot + last, tot - last, tot + 4, tot - 3].filter((x, i, a) => x > 0 && a.indexOf(x) === i).slice(0, 4);
  return { id: 'au' + toTiles(s.c).join() + s.win, prompt: { en: `Won on a discard, ${tk(s.win)}, with nothing claimed. It contains ${s.f.lines.map((l) => `{${l.id}}${l.count > 1 ? ' ×' + l.count : ''}`).join(', ')}. What is the total?`, zh: `门前点和${tk(s.win)}。这手牌含有${s.f.lines.map((l) => `{${l.id}}${l.count > 1 ? '×' + l.count : ''}`).join('、')}，共计多少番？` }, show: base.map((g) => ({ tiles: g })), kind: 'choice', options: opts.map((x) => ({ text: L(String(x), `${x} 番`) })), answer: [0], explain: lineText(s.f) };
};
const enough: Gen = (r) => {
  const base = r() < 0.45 ? (pick(r, PATTERN_HANDS.slice(0, 5))[1](r) as Tile[][]).slice() : [];
  while (base.length < 4) { if (r() < 0.8) { const b = 9 * randInt(r, 3) + randInt(r, 7); base.push([b, b + 1, b + 2]); } else { const t = randInt(r, 34); base.push([t, t, t]); } }
  const p = randInt(r, 34); base.push([p, p]);
  const s = scored(base, r); if (!s || s.f.total > 20) return null;
  return yesNo('en' + toTiles(s.c).join() + s.win, { en: `This hand is complete, won on a discard ${tk(s.win)} with nothing claimed. Is it worth the 8 {fan} minimum?`, zh: `这手牌已成型，门前点和${tk(s.win)}。够不够 8 {fan}起和？` }, s.f.total >= 8, lineText(s.f), base.map((g) => ({ tiles: g })));
};
const PLACES: T[] = [L('the discarder', '点炮者'), L('each of the other two', '另外两家每家'), L('you, in total', '你一共')];
const payWho: Gen = (r) => {
  const n = 8 + randInt(r, 40), self = r() < 0.4, what = randInt(r, self ? 2 : 3), c = payments(n, 0, self ? undefined : 1);
  const ask: [T, number][] = self
    ? [[L('How much does each of the others pay?', '其他三家每家付多少？'), 8 + n], [L('How much do you collect in total?', '你一共收多少？'), c[0]]]
    : [[{ en: `How much does ${PLACES[0].en} pay?`, zh: `${PLACES[0].zh}付多少？` }, 8 + n], [{ en: `How much does ${PLACES[1].en} pay?`, zh: `${PLACES[1].zh}付多少？` }, 8], [L('How much do you collect in total?', '你一共收多少？'), c[0]]];
  const [text, ans] = ask[what];
  const opts = [ans, ...[8 + n, 8, n, 24 + n, 24 + 3 * n, 3 * n].filter((x) => x !== ans)].filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
  return { id: `pay${n}${self ? 's' : 'd'}${what}`, prompt: { en: `You win a ${n} {fan} hand ${self ? 'by {zimo}' : 'on a discard'}. ${text.en}`, zh: `你${self ? '{zimo}' : '{dianhu}'}一手 ${n} {fan}的牌。${text.zh}` }, kind: 'choice', options: opts.map((x) => ({ text: L(String(x), String(x)) })), answer: [0], explain: self ? { en: `All three pay 8 + ${n} = ${8 + n}, so you collect ${c[0]}.`, zh: `三家各付 8 + ${n} = ${8 + n}，共收 ${c[0]}。` } : { en: `The discarder pays 8 + ${n} = ${8 + n}. The others pay 8 each. You collect ${c[0]}.`, zh: `点炮者付 8 + ${n} = ${8 + n}，另外两家各付 8，共收 ${c[0]}。` } };
};
const payLoser: Gen = (r) => {
  const n = 8 + randInt(r, 40), role = randInt(r, 3), pay = role === 1 ? 8 : 8 + n;
  const story = [{ en: `You throw a tile and another player wins ${n} {fan} on it.`, zh: `你打出的牌被别人和了 ${n} {fan}。` }, { en: `One opponent wins ${n} {fan} on another opponent’s discard.`, zh: `一位对手和了另一位对手打出的牌，${n} {fan}。` }, { en: `An opponent wins ${n} {fan} by {zimo}.`, zh: `一位对手{zimo}，${n} {fan}。` }][role];
  return { id: `pl${n}-${role}`, prompt: { en: `${story.en} What do you pay?`, zh: `${story.zh}你付多少？` }, kind: 'choice', options: [pay, ...[8, 8 + n, n, 0].filter((x) => x !== pay)].slice(0, 4).map((x) => ({ text: L(String(x), String(x)) })), answer: [0], explain: role === 1 ? L('You did not throw it, so you pay only the basic 8.', '不是你点的炮，只付底分 8。') : { en: `You pay 8 + ${n} = ${pay}.`, zh: `你付 8 + ${n} = ${pay}。` } };
};
const safest: Gen = (r) => {
  const ts = others(r, [], 4), vis = emptyCounts(); ts.forEach((t) => { vis[t] = randInt(r, 4); });
  const risk = ts.map((t) => ({ t, x: discardRisk(t, vis, 20, 'official') })).sort((a, b) => a.x - b.x);
  if (risk[1].x < risk[0].x * 1.8 + 0.004) return null;
  const seen = ts.flatMap((t) => new Array(vis[t]).fill(t)); if (seen.length < 3) return null;
  return { id: 'sf' + ts.map((t) => t + ':' + vis[t]).join(), prompt: L('It is late, and you want to play safe. Which of these is least likely to be won on?', '已到后期，你想防守。哪一张最不容易点炮？'), show: [{ tiles: shuffle(r, seen), cap: L('On the table', '桌面上的牌') }], kind: 'choice', options: risk.map((x) => ({ tiles: [x.t] })), answer: [0], explain: { en: `${tk(risk[0].t)}: ${vis[risk[0].t]} already visible${isHonor(risk[0].t) ? ', and it is an {honor}' : ''}. In simulated hands this kind of tile was won on ${risk[0].x < 0.005 ? 'less than 0.5%' : `about ${(risk[0].x * 100).toFixed(1)}%`} of the time at this stage, against about ${(risk[3].x * 100).toFixed(1)}% for ${tk(risk[3].t)}.`, zh: `${tk(risk[0].t)}桌面已出现 ${vis[risk[0].t]} 张${isHonor(risk[0].t) ? '，又是{honor}' : ''}。模拟对局中，这一阶段打这类牌点炮的机会${risk[0].x < 0.005 ? '不到 0.5%' : `约为 ${(risk[0].x * 100).toFixed(1)}%`}，而${tk(risk[3].t)}约为 ${(risk[3].x * 100).toFixed(1)}%。` } };
};

/* ---------- pools ---------- */


const N = (n: number, zh = '') => L(String(n), String(n) + zh);
export const POOLS: Record<string, Pool> = {
  tiles: { gens: [nameTile, findTile, oddSuit], fixed: [
    q('tiles', L('How many copies of each tile are there?', '每种牌有几张？'), [N(4), N(2), N(3), N(1)], L('Four of each kind, so 34 kinds make 136 tiles.', '每种 4 张，34 种共 136 张。')),
    q('tiles', L('How many tiles are in a set without {flower|s}?', '不算{flower}，一副麻将有多少张？'), [N(136), N(144), N(108), N(152)], L('34 kinds with four copies each: 136. With eight {flower|s} it is 144.', '34 种各 4 张，共 136 张，加上 8 张{flower}是 144 张。')),
    q('tiles', L('What does this tile show?', '这张牌是什么？'), [L('1 of {bamboo}', '一条'), L('A {flower}', '{flower}'), L('A {dragon}', '{dragon}'), L('A joker', '百搭牌')], L('The bird is the 1 of {bamboo}.', '画着鸟的是一条。'), ['1s']),
    q('tiles', L('Which group are these?', '这几张属于哪一类？'), [L('{^dragon|s}', '{dragon}'), L('{^wind|s}', '{wind}'), L('{^bamboo}', '{bamboo}'), L('{^flower|s}', '{flower}')], L('Red, Green and White are the three {dragon|s}.', '中、发、白是三种{dragon}。'), ['CFP']),
    q('tiles', L('Which group are these?', '这几张属于哪一类？'), [L('{^wind|s}', '{wind}'), L('{^dragon|s}', '{dragon}'), L('{^characters}', '{characters}'), L('{^flower|s}', '{flower}')], L('East, South, West and North are the four {wind|s}.', '东、南、西、北是四种{wind}。'), ['ESWN']),
    q('tiles', L('Why can {honor|s} never form a run?', '为什么{honor}不能组成顺子？'), [L('They have no number order', '它们没有序数次序'), L('There are too few of them', '数量太少'), L('They are bonus tiles', '它们是花牌'), L('They can, in one suit', '同花色时可以')], L('A run needs consecutive numbers. {^honor|s} have none.', '顺子需要序数相连，{honor}没有序数。')),
    q('tiles', L('How many different {honor|s} are there?', '{honor}共有几种？'), [N(7), N(4), N(3), N(9)], L('Four {wind|s} and three {dragon|s}.', '四种{wind}加三种{dragon}。')),
    q('tiles', L('What do {flower|s} do in the national standard?', '国标中{flower}有什么用？'), [L('They are set aside, replaced, and add 1 point each', '亮出并补牌，每张加 1 番'), L('They can stand in for any tile', '可以当任何牌用'), L('They form runs', '可以组成顺子'), L('They end the hand', '摸到就结束')], L('{^flower|s} only add a bonus after you win.', '{flower}只在和牌后加番。')),
  ] },
  shape: { gens: [setKind, completeSet, isWinning, isWinning], fixed: [
    q('shape', L('What does a standard winning hand look like?', '基本的和牌牌型是什么？'), [L('Four sets and a pair', '四副一将'), L('Five sets', '五副牌'), L('Three sets and two pairs', '三副两对'), L('Seven runs', '七副顺子')], L('4 × 3 + 2 = 14 tiles.', '4 × 3 + 2 = 14 张。')),
    q('shape', L('How many tiles do you hold when you win, with no {kong|s}?', '没有开杠时，和牌时共有几张牌？'), [N(14), N(13), N(12), N(16)], L('13 in hand plus the winning tile.', '手牌 13 张加上所和的一张。')),
    q('shape', L('Can a winning hand have four triplets and no runs?', '四副全是刻子可以和牌吗？'), [L('Yes, any mix is fine', '可以，搭配不限'), L('No, at least one run is needed', '不可以，至少要一副顺子'), L('Only with {honor|s}', '只有字牌才行')], L('Runs and triplets mix freely.', '顺子和刻子可以任意搭配。')),
    q('shape', L('Is this a run?', '这是一副顺子吗？'), [L('No, runs do not wrap around', '不是，顺子不能循环'), L('Yes', '是'), L('Only if it is the last set', '最后一副时才算')], L('After 9 the suit ends. 8-9-1 is not consecutive.', '九之后就结束了，8、9、1 不相连。'), ['891s']),
    q('shape', L('How many pairs does a four-set hand need?', '四副牌的和牌需要几对将？'), [L('Exactly one', '正好一对'), L('At least one', '至少一对'), L('Two', '两对'), L('None', '不需要')], L('Four sets and exactly one pair.', '四副牌加正好一对将。')),
    q('shape', L('What do these five tiles contain?', '这五张牌包含什么？'), [L('One run and one pair', '一副顺子和一对将'), L('Two runs', '两副顺子'), L('A triplet and a pair', '一副刻子和一对将'), L('Nothing', '什么都没有')], L('[3p] [4p] [5p] and [5p] [5p].', '[3p] [4p] [5p] 加 [5p] [5p]。'), ['34555p']),
  ] },
  turn: { gens: [nextSeat, seatOf, drawsLeft, nextDealer, wallCount], fixed: [
    q('turn', L('How many tiles do you hold between turns?', '不轮到你时，手中有几张牌？'), [N(13), N(14), N(12), N(16)], L('13. You reach 14 only after drawing.', '13 张，摸牌后才是 14 张。')),
    q('turn', L('Who plays first?', '谁先行牌？'), [L('The {dealer}, sitting East', '坐东的{dealer}'), L('The youngest player', '年纪最小的'), L('North', '北家'), L('Whoever has the best hand', '牌最好的人')], L('East is the {dealer} and starts.', '东家是{dealer}，先行。')),
    q('turn', L('You draw a tile and it does not win. What must you do?', '你摸了一张牌，没有和。接下来必须做什么？'), [L('Throw one tile', '打出一张牌'), L('Throw the tile you drew', '必须打刚摸的那张'), L('Draw again', '再摸一张'), L('Pass', '跳过')], L('Throw any one tile. It need not be the one you just drew.', '打出任意一张，不必是刚摸到的。')),
    q('turn', L('The {wall} is empty and nobody has won. What happens?', '{wall}摸完了还没有人和牌，怎么办？'), [L('The hand ends with no winner', '本盘结束，没有赢家'), L('The {dealer} wins', '{dealer}获胜'), L('Discards are shuffled and reused', '把打出的牌洗了再用'), L('Everyone redraws', '大家重新摸牌')], L('It is a {huangpai}. Nobody pays.', '这叫{huangpai}，互不付分。')),
    q('turn', L('In the national standard, when does the {dealer} change?', '国标中什么时候轮换{dealer}？'), [L('After every hand', '每盘之后'), L('Only when the dealer loses', '庄家没和才换'), L('Every four hands', '每四盘'), L('Never', '不换')], L('It always moves on, even if the dealer won.', '不论庄家是否和牌都要轮换。')),
    q('turn', L('How many hands make one round?', '一圈有几盘？'), [N(4), N(1), N(8), N(16)], L('Each player is {dealer} once.', '每人当一次{dealer}。')),
    q('turn', L('Which way do turns pass?', '行牌顺序是怎样的？'), [L('To the player on your right', '传给右手边的下家'), L('To the player on your left', '传给左手边的上家'), L('Across the table', '传给对家'), L('In any order', '没有顺序')], L('East, South, West, North, which runs to the right around the table.', '东、南、西、北，沿右手方向进行。')),
    q('turn', L('Can you look at the discards already on the table?', '桌面上已打出的牌可以随时查看吗？'), [L('Yes, they are face up for everyone', '可以，全部正面朝上'), L('Only your own', '只能看自己的'), L('Only the last one', '只能看最后一张'), L('No', '不可以')], L('Reading the discards is a key skill. They show what is gone.', '看牌池是重要的技巧，可以知道哪些牌已经没有了。')),
  ] },
  claims: { gens: [canClaim, canClaim, priority], fixed: [
    q('claims', L('Whose discards can you {chow}?', '你可以{chow}谁打出的牌？'), [L('Only the {shangjia}', '只有{shangjia}'), L('Anyone', '任何一家'), L('Only the {dealer}', '只有{dealer}'), L('Only the player across', '只有对家')], L('{^chow} is the one claim with a seat restriction.', '{chow}是唯一有座位限制的。')),
    q('claims', L('After a {pung}, what do you do next?', '{pung}了之后要做什么？'), [L('Discard, without drawing', '直接打牌，不摸牌'), L('Draw, then discard', '先摸牌再打牌'), L('Wait for your next turn', '等下一轮'), L('Draw a replacement tile', '补一张牌')], L('The claimed tile replaces your draw.', '碰到的那张就相当于摸牌。')),
    q('claims', L('After a {kong}, what do you do next?', '{kong}了之后要做什么？'), [L('Draw a replacement tile, then discard', '补一张牌，再打牌'), L('Discard at once', '直接打牌'), L('Skip a turn', '停一轮'), L('Show your hand', '亮出手牌')], L('A {kong} uses four tiles as one set, so you need one more.', '{kong}用四张当一副，所以要补一张。')),
    q('claims', L('What happens to a set you completed with a claim?', '吃碰之后的那副牌怎么处理？'), [L('It lies face up and cannot be changed', '亮在桌上，不能再变动'), L('It goes back into your hand', '收回手里'), L('It is discarded', '打掉'), L('You may rearrange it later', '以后可以重组')], L('{^fulu|s} are fixed for the rest of the hand.', '{fulu}在本盘中固定不变。')),
    q('claims', L('You need [6p] to win with [5p] [7p]. The player across throws it. May you take it?', '你用 [5p] [7p] 听 [6p]，对家打出了 [6p]，可以要吗？'), [L('Yes, a win can come from anyone', '可以，和牌可以要任何一家的牌'), L('No, runs only come from the left', '不可以，顺子只能要上家的'), L('Only if nobody wants to {pung}', '没有人碰时才可以')], L('The seat restriction applies to {chow}, not to winning.', '座位限制只针对{chow}，不针对和牌。')),
    q('claims', L('Which of your declarations can another player win on?', '你做哪种动作时，别人可能抢和你的牌？'), [L('Adding a fourth tile to an exposed {pung}', '给碰出的刻子加杠'), L('A {concealedKong}', '{concealedKong}'), L('A {chow}', '{chow}'), L('None', '没有')], L('That is {robbingTheKong}.', '这叫{robbingTheKong}。')),
    q('claims', L('Must you claim a tile you could use?', '能吃能碰的时候必须动手吗？'), [L('No, you may always pass', '不必，随时可以放过'), L('Yes', '必须'), L('Only a {pung}', '只有碰是必须的')], L('Claims are optional, and passing is often right.', '吃碰是自愿的，很多时候放过更好。')),
  ] },
  winning: { gens: [findWaits, isReady, countLeft], fixed: [
    q('winning', L('What does {ting} mean?', '{ting}是什么意思？'), [L('One tile from winning', '差一张就能和牌'), L('You have already won', '已经和牌'), L('You must discard', '必须打牌'), L('It is your turn', '轮到你了')], L('One more tile completes the hand.', '再来一张就成和。')),
    q('winning', L('Which wait has the most winning tiles?', '哪种听牌的和牌张数最多？'), [L('Holding [4s] [5s]', '手持 [4s] [5s]'), L('Holding [4s] [6s]', '手持 [4s] [6s]'), L('Holding [8s] [9s]', '手持 [8s] [9s]'), L('Holding a lone [5s]', '单吊 [5s]')], L('[4s] [5s] takes [3s] or [6s]: up to 8.', '[4s] [5s] 可和 [3s] [6s]，最多 8 张。')),
    q('winning', L('You draw the winning tile yourself. What is that called?', '自己摸到和牌的那张，叫什么？'), [L('{^zimo}', '{zimo}'), L('{^dianhu}', '{dianhu}'), L('{^kong}', '{kong}'), L('{^huangpai}', '{huangpai}')], L('{^zimo}: the tile came from the wall.', '{zimo}：牌来自牌墙。')),
    q('winning', L('A lone tile waiting for its pair can win on how many copies at most?', '单吊一张作将，最多还有几张可和？'), [N(3), N(4), N(2), N(8)], L('You hold one, so three are left.', '自己有一张，最多还剩三张。')),
    q('winning', L('You wait on [2m] and [5m]. Two [5m] are on the table and you hold none of either. How many can win?', '你听 [2m] [5m]，桌面有两张 [5m]，你手里都没有。最多几张可和？'), [N(6), N(8), N(4), N(2)], L('4 + (4 − 2) = 6.', '4 + (4 − 2) = 6。')),
    q('winning', L('You wait on [7m] with [6m] [8m]. How could you widen the wait?', '你用 [6m] [8m] 听 [7m]，怎样能让听牌变宽？'), [L('Draw [5m], throw [8m]', '摸到 [5m]，打掉 [8m]'), L('Declare a {kong}', '开{kong}'), L('Nothing can change', '不可能改变'), L('Draw [9m], throw [6m]', '摸到 [9m]，打掉 [6m]')], L('[5m] [6m] waits on [4m] and [7m]. [8m] [9m] would still wait on [7m] alone.', '[5m] [6m] 听 [4m] [7m]，而 [8m] [9m] 仍然只听 [7m]。')),
  ] },
  choosing: { gens: [bestDiscard, bestDiscard, compareShapes], fixed: [
    q('choosing', L('Nothing else connects. Which lone tile is usually thrown first?', '都是孤张时，通常先打哪一张？'), [L('[N] North', '[N] 北风'), L('[5p]', '[5p]'), L('[3s]', '[3s]'), L('[7m]', '[7m]')], L('A lone {honor} can only become a pair or triplet.', '单张{honor}只能成对或成刻。')),
    q('choosing', L('Which lone tile is worth the most?', '哪张孤张最有价值？'), [L('[5m]', '[5m]'), L('[1m]', '[1m]'), L('[9m]', '[9m]'), L('[E]', '[E]')], L('A 5 connects with 3, 4, 6 and 7.', '五能与三、四、六、七搭上。')),
    q('choosing', L('What makes one discard better than another?', '怎样判断哪种打法更好？'), [L('You stay as close, with more helpful tiles left', '不退步，而且进张更多'), L('It was drawn most recently', '是刚摸到的牌'), L('It is the highest number', '数字最大'), L('It matches the last discard', '和上一张打出的牌相同')], L('First stay close to winning, then count the tiles that help.', '先保证不退步，再比较进张的多少。')),
    q('choosing', L('You have five partial sets and need only four sets. What now?', '已有五组搭子，但只需要四副，怎么办？'), [L('Break up the weakest one', '拆掉最差的一组'), L('Keep all of them', '全部保留'), L('Break a finished set', '拆已成的副子'), L('Always break the pair', '一定拆对子')], L('Usually an edge or closed shape goes first.', '通常先拆边张或坎张搭子。')),
    q('choosing', L('You need [4p]. Three are already on the table. What does that mean?', '你需要 [4p]，桌面已有三张，说明什么？'), [L('Only one is left, so look for another plan', '只剩一张，应当另作打算'), L('It is about to come', '马上就要来了'), L('Nothing', '没有影响'), L('You should {kong}', '应该{kong}')], L('Discards are never reused. Count what is left.', '打出的牌不会再回来，要数剩余张数。')),
    q('choosing', L('Is it always right to claim a tile that completes a set?', '能凑成一副时，一定要吃碰吗？'), [L('No, it can hurt your options', '不一定，可能限制后续变化'), L('Yes', '一定'), L('Only from the {dealer}', '只对{dealer}这样')], L('Claims fix tiles in place and can lower the value of the hand.', '吃碰会固定牌组，也可能降低番值。')),
  ] },
  pairs: { gens: [pairsAway, pairsOrSets, pairsWait, pairsDiscard], fixed: [
    q('pairs', L('You are building {sevenPairs}. A player throws a tile matching one of your singles. May you {pung} it?', '你在做{sevenPairs}，别人打出一张能和你的单张配对的牌，可以要吗？'), [L('No, only the winning tile may be claimed', '不可以，只有和牌那张能要别人的'), L('Yes', '可以'), L('Only from the left', '只能要上家的')], L('Every pair but the last must be drawn.', '除最后一对外，都必须自己摸。')),
    q('pairs', L('You hold four [6s] and have not declared a {kong}. How many pairs is that?', '你有四张 [6s] 且没有开{kong}，算几个对子？'), [N(2), N(1), N(0), N(4)], L('Two pairs, and it earns {tileHog}.', '算两个对子，并加计{tileHog}。')),
    q('pairs', L('What is {sevenPairs} worth?', '{sevenPairs}计多少番？'), [N(24), N(8), N(12), N(88)], L('24 {fan}.', '24 {fan}。')),
    q('pairs', L('How many kinds of tile can you wait on with {sevenPairs}?', '{sevenPairs}听牌时能听几种牌？'), [N(1), N(2), N(3), N(7)], L('Always the single tile you hold.', '只听手里那张单牌。')),
    q('pairs', L('Your starting hand has five pairs. What is the usual plan?', '起手就有五个对子，一般怎么打？'), [L('Go for {sevenPairs}', '做{sevenPairs}'), L('Break the pairs for runs', '拆对子做顺子'), L('Claim every {pung}', '见碰就碰'), L('Discard all pairs', '把对子打掉')], L('Five pairs is only two tiles away.', '五个对子只差两张。')),
    q('pairs', L('Which single is best to wait on late in the hand?', '后期单吊哪张牌比较好？'), [L('An {honor} with two copies left', '还剩两张的{honor}'), L('A 5 that others are collecting', '别人在收集的五'), L('A tile with no copies left', '已经没有剩余的牌'), L('It makes no difference', '没有区别')], L('Others throw {honor|s} freely, as long as some are left.', '只要还有剩余，别人更容易打出{honor}。')),
  ] },
  orphans: { gens: [orphanMissing, orphanBelongs, orphanCount, orphanDead], fixed: [
    q('orphans', L('You hold all thirteen kinds once each. How many kinds win?', '十三种牌各有一张，能和几种牌？'), [N(13), N(1), N(7), N(9)], L('Any of them can become the pair.', '任何一种都可以成对。')),
    q('orphans', L('What is {thirteenOrphans} worth?', '{thirteenOrphans}计多少番？'), [N(88), N(24), N(64), N(12)], L('88 {fan}, the top value.', '88 {fan}，最高番值。')),
    q('orphans', L('With how many different kinds in your starting hand is it worth a try?', '起手有几种幺九牌时值得尝试？'), [L('9 or more', '九种以上'), L('5 or more', '五种以上'), L('3 or more', '三种以上'), L('Only 13', '必须十三种')], L('With nine kinds you still need five more tiles, so treat it as a long shot.', '九种时还差五张，仍然是冒险。')),
    q('orphans', L('Can {thirteenOrphans} contain a run?', '{thirteenOrphans}里能有顺子吗？'), [L('No, there are no sets at all', '不能，完全没有成副的牌'), L('Yes, one', '可以有一副'), L('Only 789', '只能是 789')], L('It is twelve singles and one pair.', '它是十二张单牌加一对。')),
    q('orphans', L('May you claim tiles while building it?', '做牌途中可以吃碰吗？'), [L('No, only the winning tile', '不可以，只有和牌那张可以要'), L('Yes, {pung} only', '可以碰'), L('Yes, freely', '可以随意')], L('A claimed set would break the pattern.', '一旦动手，牌型就不成立了。')),
  ] },
  nine: { gens: [nineMissing, nineIs, nineSplit, nineFlush], fixed: [
    q('nine', L('How many kinds of tile win when you hold the {nineGates} pattern?', '持有{nineGates}牌型时，能和几种牌？'), [N(9), N(3), N(1), N(13)], L('Every number of the suit.', '该花色的九种序数全都能和。')),
    q('nine', L('How many tiles could be left to win on, at most?', '最多还有多少张可以和？'), [N(23), N(36), N(27), N(9)], L('A suit has 36 tiles and you hold 13 of them: 36 − 13 = 23.', '一种花色 36 张，你手里有 13 张：36 − 13 = 23。')),
    q('nine', L('You {pung} the 1s on the way. Does it still count?', '途中{pung}了一，还算{nineGates}吗？'), [L('No, it must be fully concealed', '不算，必须门前清'), L('Yes', '算'), L('Yes, at half value', '算，番数减半')], L('One claim and it is just a {fullFlush}.', '一旦动手，就只是{fullFlush}。')),
    q('nine', L('What is {nineGates} worth?', '{nineGates}计多少番？'), [N(88), N(24), N(48), N(64)], L('88 {fan}.', '88 {fan}。')),
    q('nine', L('Your 14 tiles contain 1112345678999, but the 13 you held before winning were a different shape. What does it score as?', '和牌后的 14 张里包含 1112345678999，但和牌前的十三张并不是这个牌型，应计什么？'), [L('{^fullFlush}', '{fullFlush}'), L('{^nineGates}', '{nineGates}'), L('{^sevenPairs}', '{sevenPairs}'), L('Nothing', '不能计番')], L('The thirteen tiles before the win must already be the exact pattern.', '和牌之前的十三张必须已经是标准牌型。')),
  ] },
  unconnected: { gens: [knitValid, knitFits, knitValue, knitAway], fixed: [
    q('unconnected', L('How many different tiles are in the pool you choose from?', '可供选择的牌一共有几种？'), [N(16), N(14), N(13), N(9)], L('Nine numbers and seven {honor|s}. You need any 14.', '九张序数牌加七种{honor}，取其中任意 14 张。')),
    q('unconnected', L('Characters use 1-4-7. Which group may Dots use?', '万子用了 147，饼子可以用哪一组？'), [L('2-5-8 or 3-6-9', '258 或 369'), L('1-4-7', '147'), L('Any group', '任意一组'), L('Only 2-5-8', '只能 258')], L('Each suit needs a different group.', '三种花色各用不同的一组。')),
    q('unconnected', L('You have a pair of East. How does that help?', '你有一对东风，对这手牌有用吗？'), [L('It does not, one of them is wasted', '没有用，其中一张是多余的'), L('It makes the pair you need', '正好作将'), L('It is worth extra', '可以加番')], L('This hand has no pair.', '这种牌型没有将。')),
    q('unconnected', L('What is the national standard’s official name for it?', '国标的正式番种名是什么？'), [L('{^lesserHonorsKnitted}', '{lesserHonorsKnitted}'), L('{^thirteenOrphans}', '{thirteenOrphans}'), L('{^knittedStraight}', '{knittedStraight}'), L('{^chickenHand}', '{chickenHand}')], L('{^shisanbukao} is the everyday name.', '{shisanbukao}是俗称。')),
    q('unconnected', L('What is it worth with all seven {honor|s}?', '七种{honor}齐全时计多少番？'), [N(24), N(12), N(36), N(88)], L('{^greaterHonorsKnitted}: 24 {fan}.', '{greaterHonorsKnitted}：24 {fan}。')),
  ] },
  scoring: { gens: [spotPattern, spotPattern, addUp], fixed: [
    q('scoring', L('How many scoring patterns are in the national standard?', '国标共有多少个番种？'), [N(81), N(12), N(34), N(144)], L('81 patterns in 12 value levels.', '81 个番种，分 12 级番值。')),
    q('scoring', L('Your hand is a {fullFlush}. Do you add {noHonors}?', '和{fullFlush}时，要加计{noHonors}吗？'), [L('No, it is always implied', '不加，必然包含'), L('Yes, 1', '加 1 番'), L('Yes, 2', '加 2 番')], L('One suit never contains {honor|s}.', '清一色必然没有{honor}。')),
    q('scoring', L('Tiles can be read as three runs worth 24 or three triplets worth 24 plus extras. Which do you score?', '同一手牌既能拆成顺子又能拆成刻子，怎样计番？'), [L('Whichever total is higher', '取总番数高的一种'), L('Always the runs', '总是按顺子'), L('Both, added', '两种相加'), L('Always the triplets', '总是按刻子')], L('One reading only, and you choose the best.', '只能取一种拆法，可以选番值高的。')),
    q('scoring', L('{^mixedTripleChow} is made. The fourth run pairs up with two of its runs. How many extra patterns count?', '已成{mixedTripleChow}，第四副顺子能与其中两副分别组成小番种，可以再计几个？'), [N(1), N(2), N(3), N(0)], L('A leftover set combines only once.', '剩下的一副只能套算一次。')),
    q('scoring', L('What does {allChows} require?', '{allChows}的条件是什么？'), [L('Four runs and a number pair', '四副顺子加序数牌作将'), L('No claims', '不能吃碰'), L('One suit', '同一花色'), L('A two-sided wait', '必须两面听')], L('Claims are allowed, and any wait is fine.', '可以吃碰，听牌方式也不限。')),
    q('scoring', L('Won on your own draw with no claims. What do you add?', '门前清并且自摸，加计什么？'), [L('{^fullyConcealedHand}, 4', '{fullyConcealedHand}，4 番'), L('{^concealedHand}, 2, and {selfDrawn}, 1', '{concealedHand} 2 番加{selfDrawn} 1 番'), L('{^selfDrawn}, 1', '{selfDrawn}，1 番'), L('Nothing', '不加')], L('{^fullyConcealedHand} already includes the self-draw.', '{fullyConcealedHand}已包含自摸。')),
  ] },
  minimum: { gens: [enough, enough, spotPattern], fixed: [
    q('minimum', L('What is the least a winning hand must be worth?', '和牌至少要多少番？'), [N(8), N(1), N(6), N(12)], L('8 {fan} in the national standard.', '国标为 8 {fan}。')),
    q('minimum', L('Your hand is worth 6 and you have three {flower|s}. Can you win?', '手牌 6 番，另有三张{flower}，能和吗？'), [L('No, {flower|s} do not count towards the minimum', '不能，{flower}不计入起和番'), L('Yes, 9 in all', '能，一共 9 番'), L('Only by {zimo}', '只有自摸才能')], L('{^flower|s} are added only after a legal win.', '{flower}在合法和牌之后才加计。')),
    q('minimum', L('Which plan reaches 8 on its own?', '哪个番种单独就够 8 番？'), [L('{^mixedStraight}', '{mixedStraight}'), L('{^allPungs}', '{allPungs}'), L('{^halfFlush}', '{halfFlush}'), L('{^allChows}', '{allChows}')], L('{^mixedStraight} is worth 8. The 6-point patterns need help.', '{mixedStraight}计 8 番，6 番的番种还需凑番。')),
    q('minimum', L('You have an {allPungs} hand worth 6. Which extra gets you to 8?', '{allPungs}有 6 番，再加哪个就够 8 番？'), [L('A {dragonPung}', '{dragonPung}'), L('{^oneVoidedSuit}', '{oneVoidedSuit}'), L('{^noHonors}', '{noHonors}'), L('A {flower}', '一张{flower}')], L('6 + 2 = 8. The other two add only 1, and {flower|s} do not count.', '6 + 2 = 8，其他只加 1 番，{flower}不算。')),
    q('minimum', L('A win scores no pattern at all. What happens?', '和牌后一个番种都没有，怎么算？'), [L('It scores {chickenHand}, 8', '计{chickenHand}，8 番'), L('It is not a win', '不能和牌'), L('It scores 1', '计 1 番')], L('A hand with nothing is its own 8-point pattern.', '什么都没有本身就是 8 番的番种。')),
    q('minimum', L('Early on, you can {chow} a tile that fits no scoring plan. What is usually best?', '开局时能{chow}一张，但和任何番种都不搭，通常怎样最好？'), [L('Pass', '放过'), L('Take it, speed is everything', '吃，速度最重要'), L('Take it, then change plans', '先吃再改计划')], L('A fast hand under 8 cannot win.', '再快的牌不够 8 番也和不了。')),
  ] },
  payment: { gens: [payWho, payWho, payLoser], fixed: [
    q('payment', L('The hand ends as a {huangpai}. Who pays?', '{huangpai}时谁付分？'), [L('Nobody', '没有人付'), L('The {dealer}', '{dealer}'), L('Everyone who is not {ting}', '没有{ting}的人'), L('The last discarder', '最后打牌的人')], L('No winner, no payments.', '没有赢家，就不付分。')),
    q('payment', L('What does every loser pay, whatever happens?', '输家无论如何都要付多少？'), [N(8), N(0), N(4), N(24)], L('The basic 8. The value of the hand comes on top.', '底分 8，和牌的番数另计。')),
    q('payment', L('Same hand, same value. Which win earns more?', '同样番数的牌，哪种和法收得多？'), [L('{^zimo}', '{zimo}'), L('{^dianhu}', '{dianhu}'), L('They are equal', '一样多')], L('All three pay the hand’s value on a self-draw.', '自摸时三家都要付番数。')),
    q('payment', L('Do {flower|s} change the payment?', '{flower}影响付分吗？'), [L('Yes, each adds 1 to the hand’s value', '影响，每张给和牌加 1 番'), L('No', '不影响'), L('They double it', '翻倍')], L('They count after the minimum has been met.', '达到起和番之后计入。')),
    q('payment', L('How many hands make a full national standard session?', '国标正式比赛一局共多少盘？'), [N(16), N(4), N(8), N(12)], L('Four rounds of four hands.', '四圈，每圈四盘。')),
  ] },
  safety: { gens: [safest, safest, payLoser], fixed: [
    q('safety', L('Three copies of a tile are on the table. Why is the fourth fairly safe?', '某张牌桌面已有三张，为什么第四张比较安全？'), [L('Nobody can be waiting to pair it or make a triplet with it', '没有人能用它成对或成刻'), L('It is a rule', '规则规定'), L('It cannot be claimed', '不能吃碰')], L('It could still finish a run, so it is safer, not perfectly safe.', '仍可能有人用它成顺子，所以只是较安全。')),
    q('safety', L('Late in the hand you are three tiles away. What is usually best?', '已到后期，你还差三张，通常怎样最好？'), [L('Throw the safest tiles', '打最安全的牌'), L('Keep attacking', '继续进攻'), L('Claim everything', '见牌就吃碰')], L('Your chance to win is tiny, and throwing the winning tile is expensive.', '和牌机会很小，而点炮代价很高。')),
    q('safety', L('Which opponent looks most dangerous?', '哪位对手看起来最危险？'), [L('One with three exposed sets', '已有三副{fulu}的'), L('One with none', '没有副露的'), L('The {dealer}, always', '永远是{dealer}'), L('The one who discards slowly', '打牌慢的')], L('Three finished sets means at most two steps to go.', '三副已成，最多只差一两步。')),
    q('safety', L('What extra does the discarder pay compared with the other losers?', '点炮者比另外两家多付多少？'), [L('The full value of the hand', '整手牌的番数'), N(8), L('Double', '两倍'), L('Nothing', '不多付')], L('8 + {fan}, against 8.', '8 + 番数，另外两家只付 8。')),
    q('safety', L('Which is generally the safest kind of tile?', '一般来说哪类牌最安全？'), [L('An {honor} already seen twice or more', '已出现两张以上的{honor}'), L('A 5 nobody has thrown', '没有人打过的五'), L('A 3 nobody has thrown', '没有人打过的三'), L('A tile you just drew', '刚摸到的牌')], L('{^honor|s} cannot be used in runs, and few copies remain.', '{honor}不能成顺子，而且剩余不多。')),
  ] },
};

/** How many questions one attempt asks. */
export const DRILL_SIZE = 8;
/**
 * Draws a fresh drill. Questions already seen are skipped until the hand-written ones run out; the
 * generated ones practically never do.
 */
export function drawDrill(lesson: string, seen: readonly string[], seed: number): Question[] {
  const r = rng(seed), pool = POOLS[lesson], known = new Set(seen), out: Question[] = [], ids = new Set<string>();
  const fresh = shuffle(r, pool.fixed.filter((x) => !known.has(x.id))).slice(0, 3);
  // Once every rule question has been asked, bring back the two seen longest ago
  const rules = fresh.length ? fresh : pool.fixed.slice().sort((a, b) => seen.lastIndexOf(a.id) - seen.lastIndexOf(b.id)).slice(0, 2);
  for (const x of rules) { out.push(x); ids.add(x.id); }
  const order = shuffle(r, pool.gens.slice());
  for (let i = 0, tries = 0; out.length < DRILL_SIZE && tries < 6000; tries++) {
    const x = order[i % order.length](r);
    if (!x || ids.has(x.id) || (known.has(x.id) && tries < 3000)) { if (tries % 40 === 39) i++; continue; }
    out.push(x); ids.add(x.id); i++;
  }
  return shuffle(r, out).map((x) => shuffled(x, r));
}
/** Every question the learner has been shown, trimmed so storage stays small. */
export const remember = (seen: readonly string[], asked: Question[]) => [...seen, ...asked.map((x) => x.id)].slice(-200);
export { ALL_SHAPES, name as tileT, listTiles };
