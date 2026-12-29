import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeClaim, analyzeTurn } from '../src/ai/coach.ts';
import { hint, why } from '../src/ai/explain.ts';
import { resume, waitingFor } from '../src/ai/match.ts';
import { plain } from '../src/content/i18n.ts';
import { arrange } from '../src/engine/arrange.ts';
import type { Game, Rig } from '../src/engine/game.ts';
import { RULES_FULL, newGame } from '../src/engine/game.ts';
import { needs } from '../src/engine/needs.ts';
import { OPEN, asGentle, play } from './helpers.ts';

const tiles = (g: Game) => g.players.reduce((n, p) => n + p.hand.reduce((a, b) => a + b, 0) + p.flowers.length + p.melds.reduce((a, m) => a + (m.type === 'kong' ? 4 : 3), 0) + p.discards.filter((d) => !d.taken).length, 0) + g.back - g.front;

test('no tile is ever lost, and every win is a real win', () => {
  for (let i = 0; i < 60; i++) {
    const rules = i % 2 ? RULES_FULL : OPEN, { g } = play(500 + i, rules, asGentle), r = g.result!;
    // The winning discard moves to the winner's hand
    assert.equal(tiles(g), rules.flowers ? 144 : 136, `seed ${500 + i}`);
    if (r.kind !== 'win') continue;
    const p = g.players[r.winner!];
    assert.equal(needs(p.hand, p.melds.length, rules.shapes), 0);
    assert.ok(r.fan!.total >= rules.minFan);
    assert.equal(r.chips.reduce((a, b) => a + b, 0), 0);
    assert.equal(arrange(p.hand, p.melds.length).groups.flat().length, p.hand.reduce((a, b) => a + b, 0));
    if (arrange(p.hand, p.melds.length).shape === 'std') assert.ok(arrange(p.hand, p.melds.length).groups.every((x) => x.length <= 3));
  }
});

test('a saved hand resumes to exactly the same position', () => {
  const { h, g } = play(77, RULES_FULL, asGentle);
  assert.deepEqual(resume(h).result, g.result);
  const half = { ...h, moves: h.moves.slice(0, 5) }, a = resume(half);
  assert.ok(waitingFor(a)); assert.deepEqual(resume(half).players, a.players);
});

test('arranged practice deals start close to the special hand', () => {
  const start = (rig?: Rig) => { let n = 0; for (let i = 0; i < 40; i++) { const g = newGame({ seed: 900 + i, rules: OPEN, dealer: 1, roundWind: 0, rig }); n += needs(g.players[0].hand, 0, rig === 'orphans' ? 4 : rig === 'unconnected' ? 8 : 2); } return n / 40; };
  assert.ok(start('pairs') <= 3.1); assert.ok(start('orphans') <= 4.1); assert.ok(start('unconnected') <= 4.1);
});

test('hints and reasons are complete sentences in every mode and never name the tile early', () => {
  for (const rules of [OPEN, RULES_FULL]) for (let i = 0; i < 6; i++) {
    const { h } = play(300 + i, rules, asGentle);
    for (let k = 0; k <= h.moves.length; k += 3) {
      const g = resume({ ...h, moves: h.moves.slice(0, k) }), w = waitingFor(g);
      if (!w) continue;
      const a = w.k === 'turn' ? analyzeTurn(g) : analyzeClaim(g, 0, w.claims);
      assert.ok(!/@\d|\[[1-9]?[mpsESWNCFP]\]/.test(hint(a, g.players[0].hand).en));
      for (const lang of ['zh', 'py', 'en'] as const) for (const t of [hint(a, g.players[0].hand), why(a, g.players[0].hand)]) { const s = plain(t, lang); assert.ok(s.length > 5 && !/undefined|NaN|\{|\}/.test(s), s); }
    }
  }
});
