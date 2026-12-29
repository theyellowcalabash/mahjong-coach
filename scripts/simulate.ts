/** Plays many hands and reports results. Usage: node scripts/simulate.ts <hands> <seed> <basic|full> <seat0 policy: steady|gentle|coach> [others] */
import { RULES_BASIC, RULES_FULL, newGame, tilesLeft } from '../src/engine/game.ts';
import type { Rules } from '../src/engine/game.ts';
import { ALL_SHAPES } from '../src/engine/needs.ts';
import type { Policy } from '../src/ai/bots.ts';
import { botPolicy, playOut } from '../src/ai/bots.ts';

const [n, seed, mode, p0 = 'steady', rest = 'steady'] = process.argv.slice(2);
const rules: Rules = mode === 'full' ? RULES_FULL : { ...RULES_BASIC, shapes: ALL_SHAPES };
const get = async (s: string): Promise<Policy> => (s === 'coach' ? (await import('../src/ai/coach.ts')).coachPolicy() : botPolicy(s as 'steady'));
const a = await get(p0), b = await get(rest);
const wins = [0, 0, 0, 0], chips = [0, 0, 0, 0]; let draws = 0, left = 0, dealt = 0, fan = 0;
const fans: Record<string, number> = {}; const t0 = Date.now(); const winCycle: number[] = [];
for (let i = 0; i < +n; i++) {
  const g = playOut(newGame({ seed: (+seed * 1000003 + i) >>> 0, rules, dealer: i % 4, roundWind: (i >> 2) % 4 }), [a, b, b, b]);
  const r = g.result!;
  for (const s of [0, 1, 2, 3]) chips[s] += r.chips[s];
  if (r.kind === 'win') {
    wins[r.winner!]++; if (r.loser === 0) dealt++; left += tilesLeft(g); fan += r.fan!.total;
    fans[r.fan!.lines[0].id] = (fans[r.fan!.lines[0].id] ?? 0) + 1;
    const c = Math.floor((84 - tilesLeft(g)) / 4); winCycle[c] = (winCycle[c] ?? 0) + 1;
  } else draws++;
}
const w = wins.reduce((x, y) => x + y, 0);
console.log(JSON.stringify({ n: +n, wins, draws, chipsPerHand: chips.map((x) => +(x / +n).toFixed(2)), dealtIn: dealt, avgFan: +(fan / w).toFixed(1), avgLeft: +(left / w).toFixed(1), msPerHand: +((Date.now() - t0) / +n).toFixed(1), top: Object.entries(fans).sort((x, y) => y[1] - x[1]).slice(0, 10), cycles: Array.from(winCycle, (x) => x ?? 0) }));
