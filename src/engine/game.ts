/**
 * Four-player table. Everything follows from the seed and the actions taken, so a hand can be saved
 * as a short action list, resumed, or replayed with the coach in the learner's seat.
 */
import type { Counts, Meld, Tile } from './tiles.ts';
import { KINDS, emptyCounts, isFlower, meldTiles } from './tiles.ts';
import type { FanResult } from './fan.ts';
import { score } from './fan.ts';
import type { Shapes } from './needs.ts';
import { KNIT, KNITTED, ORPHAN_TILES, ORPHANS, PAIRS, STD, isWin, needsOrphans, needsPairs, needsStd, needsUnconnected } from './needs.ts';
import { pick, randInt, rng, shuffle } from './rng.ts';

export type Seat = 0 | 1 | 2 | 3;
export interface Rules {
  shapes: Shapes;
  /** 0, or 8 for the official minimum. */
  minFan: number;
  flowers: boolean;
  /** Chips change hands. */
  scoring: boolean;
}
/** Practice deals give the learner a head start towards one special hand. */
export type Rig = 'pairs' | 'orphans' | 'nine' | 'unconnected';
export interface GameConfig { seed: number; rules: Rules; dealer: number; roundWind: number; rig?: Rig; }

export interface Player {
  hand: Counts;
  melds: Meld[];
  discards: { tile: Tile; taken?: boolean }[];
  flowers: Tile[];
  drawn: Tile | null;
}
export type TurnAction =
  | { t: 'discard'; tile: Tile }
  | { t: 'kong'; tile: Tile } // concealed, or added to an exposed pung
  | { t: 'win' };
export type Claim = { t: 'win' } | { t: 'pung' } | { t: 'kong' } | { t: 'chow'; tile: Tile } | { t: 'pass' };
export interface Offer { seat: number; claims: Claim[]; }

export interface Result {
  kind: 'win' | 'draw';
  winner?: number;
  loser?: number; // who discarded the winning tile
  selfDraw?: boolean;
  winTile?: Tile;
  fan?: FanResult;
  flowers?: number;
  chips: number[];
}
export type LogEntry =
  | { seat: number; e: 'draw' | 'discard'; tile: Tile }
  | { seat: number; e: 'chow' | 'pung' | 'kong'; tile: Tile; from?: number; concealed?: boolean }
  | { seat: number; e: 'win'; tile: Tile; from?: number }
  | { seat: -1; e: 'exhausted'; tile: -1 };

export interface Game {
  cfg: GameConfig;
  wall: Tile[];
  front: number;
  back: number;
  players: Player[];
  turn: number;
  phase: 'act' | 'claim' | 'over';
  /** Tile on offer during the claim phase. */
  offer: { seat: number; tile: Tile; robbing: boolean } | null;
  visible: Counts;
  kongDraw: boolean;
  steps: number;
  result: Result | null;
  log: LogEntry[];
}

export const seatWind = (g: { cfg: GameConfig }, seat: number) => (seat - g.cfg.dealer + 4) % 4;
export const tilesLeft = (g: Game) => g.back - g.front;

export function buildWall(cfg: GameConfig): Tile[] {
  const r = rng(cfg.seed);
  const wall: Tile[] = [];
  for (let t = 0; t < KINDS; t++) for (let i = 0; i < 4; i++) wall.push(t);
  if (cfg.rules.flowers) for (let f = 34; f < 42; f++) wall.push(f);
  shuffle(r, wall);
  if (cfg.rig) {
    const want: Tile[] = [];
    if (cfg.rig === 'pairs') { const k = shuffle(r, [...Array(34).keys()]).slice(0, 4); for (const t of k) want.push(t, t); }
    if (cfg.rig === 'orphans') want.push(...shuffle(r, ORPHAN_TILES.slice()).slice(0, 10));
    if (cfg.rig === 'nine') { const o = 9 * randInt(r, 3); want.push(...shuffle(r, [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8]).slice(0, 10).map((x) => x + o)); }
    if (cfg.rig === 'unconnected') want.push(...shuffle(r, [...pick(r, KNITTED), 27, 28, 29, 30, 31, 32, 33]).slice(0, 10));
    want.forEach((t, i) => { const j = wall.indexOf(t, i); [wall[i], wall[j]] = [wall[j], wall[i]]; });
  }
  return wall;
}

export function newGame(cfg: GameConfig): Game {
  const wall = buildWall(cfg);
  const g: Game = {
    cfg, wall, front: 0, back: wall.length,
    players: [0, 1, 2, 3].map(() => ({ hand: emptyCounts(), melds: [], discards: [], flowers: [], drawn: null })),
    turn: cfg.dealer, phase: 'act', offer: null, visible: emptyCounts(), kongDraw: false, steps: 0, result: null, log: [],
  };
  for (let s = 0; s < 4; s++) for (let i = 0; i < 13; i++) take(g, s, g.wall[g.front++]);
  draw(g, cfg.dealer, false);
  return g;
}

function take(g: Game, s: number, t: Tile): { tile: Tile; replaced: boolean } {
  let replaced = false;
  while (isFlower(t)) { g.players[s].flowers.push(t); replaced = true; if (g.back <= g.front) return { tile: -1, replaced }; t = g.wall[--g.back]; }
  g.players[s].hand[t]++;
  return { tile: t, replaced };
}

const RIG_NEEDS: Record<Rig, (c: Counts) => number> = {
  pairs: needsPairs, orphans: needsOrphans, unconnected: needsUnconnected,
  nine: (c) => Math.min(...[0, 9, 18].map((o) => { let n = 14; for (let i = 0; i < 9; i++) n -= Math.min(c[o + i], i % 8 === 0 ? 3 : 1); return n; })),
};
/** On practice deals, now and then bring a helpful tile forward for the learner. */
function helpDraw(g: Game, s: number) {
  const rig = g.cfg.rig;
  if (!rig || s !== 0 || g.players[0].melds.length || rng(g.cfg.seed + 7919 * g.steps)() > 0.4) return;
  const h = g.players[0].hand, f = RIG_NEEDS[rig], now = f(h);
  for (let i = g.front; i < g.back; i++) {
    const t = g.wall[i];
    if (isFlower(t) || h[t] >= 4) continue;
    h[t]++; const better = f(h) < now || now <= 1 && needsStd(h, 0) === 0; h[t]--;
    if (better) { [g.wall[g.front], g.wall[i]] = [g.wall[i], g.wall[g.front]]; return; }
  }
}

function draw(g: Game, s: number, afterKong: boolean) {
  if (g.back <= g.front) return exhausted(g);
  if (!afterKong) helpDraw(g, s);
  const got = take(g, s, afterKong ? g.wall[--g.back] : g.wall[g.front++]);
  if (got.tile < 0) return exhausted(g);
  g.turn = s; g.phase = 'act'; g.offer = null;
  g.players[s].drawn = got.tile;
  g.kongDraw = afterKong && !got.replaced;
  g.log.push({ seat: s, e: 'draw', tile: got.tile });
}
function exhausted(g: Game) {
  g.phase = 'over'; g.offer = null;
  g.result = { kind: 'draw', chips: [0, 0, 0, 0] };
  g.log.push({ seat: -1, e: 'exhausted', tile: -1 });
}

/** Scores the hand `seat` would win with, or null when it is not a win or is below the minimum. */
export function winScore(g: Game, seat: number, tile: Tile, selfDraw: boolean, robbing = false): FanResult | null {
  const p = g.players[seat], hand = selfDraw ? p.hand : p.hand.slice();
  if (!selfDraw) hand[tile]++;
  if (hand[tile] > 4 || !isWin(hand, p.melds.length, g.cfg.rules.shapes)) return null;
  const f = score({
    hand, melds: p.melds, winTile: tile, selfDraw, seatWind: seatWind(g, seat), roundWind: g.cfg.roundWind,
    lastOfKind: g.visible[tile] === (selfDraw || robbing ? 3 : 4), kong: selfDraw ? g.kongDraw : robbing, lastTile: tilesLeft(g) === 0,
  }, g.cfg.rules.shapes);
  return f && f.total >= g.cfg.rules.minFan ? f : null;
}

export function turnActions(g: Game): TurnAction[] {
  if (g.phase !== 'act') return [];
  const p = g.players[g.turn], out: TurnAction[] = [];
  if (p.drawn !== null && winScore(g, g.turn, p.drawn, true)) out.push({ t: 'win' });
  if (p.drawn !== null && tilesLeft(g) > 0) {
    for (let t = 0; t < KINDS; t++) if (p.hand[t] === 4 || (p.hand[t] && p.melds.some((m) => m.type === 'pung' && m.tile === t))) out.push({ t: 'kong', tile: t });
  }
  for (let t = 0; t < KINDS; t++) if (p.hand[t]) out.push({ t: 'discard', tile: t });
  return out;
}

export function offers(g: Game): Offer[] {
  if (g.phase !== 'claim' || !g.offer) return [];
  const { seat: from, tile, robbing } = g.offer;
  const out: Offer[] = [];
  for (let d = 1; d < 4; d++) {
    const s = (from + d) % 4, h = g.players[s].hand, claims: Claim[] = [];
    if (winScore(g, s, tile, false, robbing)) claims.push({ t: 'win' });
    if (!robbing && tilesLeft(g) > 0) {
      if (h[tile] === 3) claims.push({ t: 'kong' });
      if (h[tile] >= 2) claims.push({ t: 'pung' });
      if (d === 1 && tile < 27) {
        const r = tile % 9;
        for (let lo = Math.max(0, r - 2); lo <= Math.min(6, r); lo++) {
          const base = tile - r + lo;
          if ([0, 1, 2].every((i) => base + i === tile || h[base + i] > 0)) claims.push({ t: 'chow', tile: base });
        }
      }
    }
    if (claims.length) out.push({ seat: s, claims: [...claims, { t: 'pass' }] });
  }
  return out;
}

/** The player whose turn it is acts. */
export function act(g: Game, a: TurnAction) {
  if (g.phase !== 'act') throw new Error('not a turn');
  const s = g.turn, p = g.players[s];
  g.steps++;
  if (a.t === 'win') {
    const f = p.drawn !== null ? winScore(g, s, p.drawn, true) : null;
    if (!f) throw new Error('not a winning hand');
    return win(g, s, p.drawn!, f, undefined);
  }
  if (!p.hand[a.tile]) throw new Error('tile not in hand');
  if (a.t === 'discard') {
    p.hand[a.tile]--; p.drawn = null; g.visible[a.tile]++; g.kongDraw = false;
    p.discards.push({ tile: a.tile });
    g.log.push({ seat: s, e: 'discard', tile: a.tile });
    g.offer = { seat: s, tile: a.tile, robbing: false };
    g.phase = 'claim';
    return;
  }
  if (tilesLeft(g) === 0) throw new Error('no replacement tile');
  if (p.hand[a.tile] === 4) {
    p.hand[a.tile] = 0; p.melds.push({ type: 'kong', tile: a.tile, concealed: true });
    g.log.push({ seat: s, e: 'kong', tile: a.tile, concealed: true });
    p.drawn = null;
    return draw(g, s, true);
  }
  // Adding to an exposed pung: others may rob it before the replacement tile is drawn
  if (!p.melds.some((m) => m.type === 'pung' && m.tile === a.tile)) throw new Error('no pung to extend');
  g.offer = { seat: s, tile: a.tile, robbing: true };
  p.hand[a.tile]--; p.drawn = null;
  g.log.push({ seat: s, e: 'kong', tile: a.tile });
  g.phase = 'claim';
}

/** Resolves everyone's answer to the tile on offer. A win beats a pung or kong, which beats a chow. */
export function claim(g: Game, choices: Partial<Record<number, Claim>>) {
  if (g.phase !== 'claim' || !g.offer) throw new Error('nothing to claim');
  const { seat: from, tile, robbing } = g.offer;
  g.steps++;
  const order = [1, 2, 3].map((d) => (from + d) % 4);
  const valid = offers(g);
  const chosen = order.map((s) => {
    const c = choices[s], o = valid.find((v) => v.seat === s);
    return { s, c: c && o?.claims.some((x) => x.t === c.t && (x.t !== 'chow' || x.tile === (c as { tile: Tile }).tile)) ? c : ({ t: 'pass' } as Claim) };
  });
  const w = chosen.find((x) => x.c.t === 'win');
  if (w) {
    const f = winScore(g, w.s, tile, false, robbing)!;
    if (!robbing) g.players[from].discards.at(-1)!.taken = true;
    g.players[w.s].hand[tile]++;
    return win(g, w.s, tile, f, from);
  }
  if (robbing) {
    const m = g.players[from].melds.find((x) => x.type === 'pung' && x.tile === tile)!;
    m.type = 'kong'; g.visible[tile]++;
    return draw(g, from, true);
  }
  const m = chosen.find((x) => x.c.t === 'pung' || x.c.t === 'kong') ?? chosen.find((x) => x.c.t === 'chow');
  if (m) {
    const p = g.players[m.s], c = m.c;
    const meld: Meld = c.t === 'chow' ? { type: 'chow', tile: c.tile, claimed: tile, from } : { type: c.t as 'pung' | 'kong', tile, claimed: tile, from };
    const own = meldTiles(meld); own.splice(own.indexOf(tile), 1);
    for (const t of own) { p.hand[t]--; g.visible[t]++; }
    p.melds.push(meld);
    g.players[from].discards.at(-1)!.taken = true;
    g.log.push({ seat: m.s, e: meld.type, tile, from });
    if (meld.type === 'kong') return draw(g, m.s, true);
    g.turn = m.s; g.phase = 'act'; g.offer = null; p.drawn = null; g.kongDraw = false;
    return;
  }
  if (tilesLeft(g) === 0) return exhausted(g);
  draw(g, (from + 1) % 4, false);
}

function win(g: Game, s: number, tile: Tile, fan: FanResult, from: number | undefined) {
  const flowers = g.players[s].flowers.length;
  g.result = {
    kind: 'win', winner: s, loser: from, selfDraw: from === undefined, winTile: tile, fan, flowers,
    chips: g.cfg.rules.scoring ? payments(fan.total + flowers, s, from) : [0, 0, 0, 0],
  };
  g.phase = 'over'; g.offer = null; g.turn = s;
  g.log.push({ seat: s, e: 'win', tile, from });
}
/** National standard settlement: 8 from everyone, plus the hand's value from the discarder or, on a self-draw, from all three. */
export function payments(points: number, winner: number, discarder?: number): number[] {
  const c = [0, 1, 2, 3].map((s) => (s === winner ? 0 : -(8 + (discarder === undefined || s === discarder ? points : 0))));
  c[winner] = -c.reduce((a, b) => a + b, 0);
  return c;
}

export const RULES_BASIC: Rules = { shapes: STD, minFan: 0, flowers: false, scoring: false };
export const RULES_FULL: Rules = { shapes: STD | PAIRS | ORPHANS | KNIT, minFan: 8, flowers: true, scoring: true };
