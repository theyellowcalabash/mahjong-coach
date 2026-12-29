/** Compares the coach's predictions with what happens. node scripts/calibrate.ts <hands> <seed> <basic|full> */
import { RULES_BASIC, RULES_FULL, newGame, act, claim, offers, tilesLeft } from '../src/engine/game.ts';
import type { Claim, TurnAction } from '../src/engine/game.ts';
import { ALL_SHAPES } from '../src/engine/needs.ts';
import { botPolicy } from '../src/ai/bots.ts';
import { analyzeClaim, analyzeTurn } from '../src/ai/coach.ts';
const [n, seed, mode] = process.argv.slice(2);
const rules = mode === 'full' ? RULES_FULL : { ...RULES_BASIC, shapes: ALL_SHAPES };
const p = botPolicy('steady'); const out: Record<string, number[]> = {}; let wins = 0, chips = 0, sq = 0, draws = 0, deal = 0, ms = 0, dec = 0, worst = 0;
for (let i = 0; i < +n; i++) {
  const g = newGame({ seed: (+seed * 99991 + i) >>> 0, rules, dealer: i % 4, roundWind: 0 });
  const rec: [string, number][] = [];
  while (g.phase !== 'over') {
    if (g.phase === 'act') {
      if (g.turn) { act(g, p.turn(g)); continue; }
      const t0 = performance.now(), a = analyzeTurn(g), dt = performance.now() - t0; ms += dt; dec++; worst = Math.max(worst, dt);
      if (Number.isFinite(a.best.value) && a.best.needs) rec.push([`${a.best.needs}|${tilesLeft(g) > 56 ? 'early' : tilesLeft(g) > 28 ? 'mid' : 'late'}`, a.best.value]);
      act(g, a.best.choice as TurnAction);
    } else { const ch: Record<number, Claim> = {}; for (const o of offers(g)) ch[o.seat] = o.seat ? p.claim(g, o.seat, o.claims) : analyzeClaim(g, 0, o.claims).best.choice as Claim; claim(g, ch); }
  }
  const r = g.result!; const y = rules.minFan ? Math.max(0, r.chips[0]) : +(r.winner === 0);
  if (r.winner === 0) wins++; if (r.kind === 'draw') draws++; if (r.loser === 0) deal++; chips += r.chips[0]; sq += r.chips[0] ** 2;
  for (const [k, v] of rec) { const o = (out[k] ??= [0, 0, 0]); o[0]++; o[1] += v; o[2] += y; }
}
console.log(JSON.stringify({ mode, n: +n, wins, draws, deal, chips, sq, ms: +(ms / dec).toFixed(1), worst: +worst.toFixed(0), out }));
