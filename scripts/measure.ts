/** Measures discard danger and how quickly other players win. node scripts/measure.ts <hands> <seed> <basic|full> */
import { RULES_BASIC, RULES_FULL, newGame, act, claim, offers, tilesLeft } from '../src/engine/game.ts';
import { ALL_SHAPES } from '../src/engine/needs.ts';
import { botPolicy } from '../src/ai/bots.ts';
import { dangerClass } from '../src/ai/risk.ts';
const [n, seed, mode] = process.argv.slice(2);
const rules = mode === 'full' ? RULES_FULL : { ...RULES_BASIC, shapes: ALL_SHAPES };
const p = botPolicy('steady');
const hit: Record<string, [number, number]> = {}; const alive = new Array(23).fill(0), won = new Array(23).fill(0);
for (let i = 0; i < +n; i++) {
  const g = newGame({ seed: (+seed * 99991 + i) >>> 0, rules, dealer: i % 4, roundWind: 0 });
  let lastCyc = -1;
  while (g.phase !== 'over') {
    const cyc = Math.floor(tilesLeft(g) / 4);
    if (cyc !== lastCyc) { alive[cyc]++; lastCyc = cyc; }
    if (g.phase === 'act') {
      const a = p.turn(g);
      if (a.t === 'discard') { const k = dangerClass(a.tile, g.visible, tilesLeft(g)); act(g, a); const w = offers(g).some((o) => o.claims.some((c) => c.t === 'win')); (hit[k] ??= [0, 0])[0]++; if (w) hit[k][1]++; }
      else act(g, a);
    } else { const ch: Record<number, any> = {}; for (const o of offers(g)) ch[o.seat] = p.claim(g, o.seat, o.claims); claim(g, ch); }
  }
  if (g.result!.kind === 'win') won[lastCyc]++;
}
console.log(JSON.stringify({ mode, danger: hit, hazardPerPlayerByTurnsLeft: alive.map((a, i) => a > 60 ? +(won[i] / a * 0.75).toFixed(3) : null), a: alive, w: won }));
