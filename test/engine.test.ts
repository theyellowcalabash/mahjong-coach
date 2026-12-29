import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrange } from '../src/engine/arrange.ts';
import { FAN_VALUES, score } from '../src/engine/fan.ts';
import type { FanId } from '../src/engine/fan.ts';
import { payments } from '../src/engine/game.ts';
import { ALL_SHAPES, STD, needs, waits } from '../src/engine/needs.ts';
import { parse, toCounts } from '../src/engine/tiles.ts';
import type { Meld } from '../src/engine/tiles.ts';

const c = (s: string) => toCounts(parse(s));
const fans = (hand: string, win: string, o: { selfDraw?: boolean; melds?: Meld[] } = {}) => {
  const r = score({ hand: c(hand), melds: o.melds ?? [], winTile: parse(win)[0], selfDraw: !!o.selfDraw, seatWind: 1, roundWind: 0 });
  return r && { total: r.total, ids: r.lines.map((l) => l.id) };
};

test('all 81 standard patterns: 80 on the hand, flowers added separately, plus the consensus kong pair', () => {
  const at = (v: number) => Object.values(FAN_VALUES).filter((x) => x === v).length;
  assert.deepEqual([88, 64, 48, 32, 24, 16, 12, 8, 6, 5, 4, 2, 1].map(at), [7, 6, 2, 3, 9, 6, 5, 9, 7, 1, 4, 10, 12]);
});

test('distance to winning', () => {
  assert.equal(needs(c('123m456p789sEEECC'), 0, STD), 0);
  assert.equal(needs(c('123m456p789sEEEC'), 0, STD), 1);
  assert.equal(needs(c('1122m3344p5566sE'), 0, STD) > 1, true);
  assert.equal(needs(c('1122m3344p5566sE'), 0, ALL_SHAPES), 1);
});

test('special waits', () => {
  assert.deepEqual(waits(c('1112345678999m'), 0, STD), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(waits(c('19m19p19sESWNCFP'), 0, ALL_SHAPES).length, 13);
  assert.deepEqual(waits(c('147m258p369sESWN'), 0, ALL_SHAPES).length, 3);
});

test('values given in the national standard', () => {
  const big: [string, string, FanId, number][] = [
    ['19m19p19sESWNCFPP', 'P', 'thirteenOrphans', 88], ['11123456789995m', '5m', 'nineGates', 88], ['1133m5577p2288sEE', 'E', 'sevenPairs', 24],
    ['147m258p369sESWNC', 'C', 'lesserHonorsKnitted', 12], ['147m258pESWNCFPP'.replace('PP', 'P') + '3s', '3s', 'greaterHonorsKnitted', 24],
  ];
  for (const [hand, win, id, min] of big) { const r = fans(hand, win); assert.ok(r, hand); assert.ok(r.ids.includes(id), `${hand}: ${r.ids}`); assert.ok(r.total >= min); }
  const r = fans('234m234p234s678p55s', '4m')!;
  assert.deepEqual(new Set(r.ids), new Set(['mixedTripleChow', 'allChows', 'allSimples', 'concealedHand']));
  assert.equal(r.total, 14);
});

test('payments follow 8 + fan and always balance', () => {
  assert.deepEqual(payments(12, 0, 2), [36, -8, -20, -8]);
  assert.deepEqual(payments(12, 0), [60, -20, -20, -20]);
});

test('a finished hand is laid out in its groups', () => {
  const g = (s: string, melds = 0, pairs = false) => { const r = arrange(c(s), melds, pairs); return [r.shape, r.groups.map((x) => x.length).join()]; };
  assert.deepEqual(g('123m456p789sEEECC'), ['std', '3,3,3,3,2']);
  assert.deepEqual(g('112233m445566pEE'), ['std', '3,3,3,3,2']);
  assert.deepEqual(g('112233m445566pEE', 0, true), ['pairs', '2,2,2,2,2,2,2']);
  assert.equal(g('19m19p19sESWNCFPP')[0], 'orphans');
  assert.equal(g('147m258p369sESWNC')[0], 'unconnected');
  assert.deepEqual(g('258m369p147sCC', 1), ['knitted', '3,3,3,2']);
});

test('scores agree with an independent calculator on saved hands', async () => {
  // Totals come from PyMahjongGB; see scripts/crosscheck
  const { readFileSync } = await import('node:fs');
  const hands = JSON.parse(readFileSync(new URL('./data/scored-hands.json', import.meta.url), 'utf8'));
  assert.ok(hands.length >= 400);
  for (const d of hands) {
    const r = score({ hand: toCounts(d.tiles), melds: d.melds, winTile: d.win, selfDraw: d.self, seatWind: d.seatWind, roundWind: d.roundWind, lastOfKind: d.lastOfKind, kong: d.kong, lastTile: d.lastTile });
    assert.equal(r?.total, d.total, JSON.stringify(d));
  }
});
