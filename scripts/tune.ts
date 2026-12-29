/** Self-play comparison of planner settings: node scripts/tune.ts <hands> <seed> '{"decay":0.35}' puts the variant in seat 0 against three defaults. */
import { RULES_FULL, newGame } from '../src/engine/game.ts';
import type { Policy } from '../src/ai/bots.ts';
import { botPolicy, playOut } from '../src/ai/bots.ts';
import { TUNE } from '../src/ai/plans.ts';
const [n, seed, variant, everyone] = process.argv.slice(2);
const base = { ...TUNE }, alt = { ...TUNE, ...JSON.parse(variant) };
const bot = botPolicy('steady');
const wrap = (p: typeof TUNE): Policy => ({ turn: (g) => { Object.assign(TUNE, p); return bot.turn(g); }, claim: (g, s, c) => { Object.assign(TUNE, p); return bot.claim(g, s, c); } });
const A = wrap(alt), B = everyone ? A : wrap(base);
let chips = 0, sq = 0, wins = 0, all = 0, fan = 0;
for (let i = 0; i < +n; i++) {
  const r = playOut(newGame({ seed: (+seed * 7919 + i) >>> 0, rules: RULES_FULL, dealer: i % 4, roundWind: 0 }), [A, B, B, B]).result!;
  chips += r.chips[0]; sq += r.chips[0] ** 2; if (r.winner === 0) wins++; if (r.kind === 'win') { all++; fan += r.fan!.total; }
}
console.log(variant.padEnd(42), 'chips/hand', (chips / +n).toFixed(2), '±', Math.sqrt(sq / +n / +n).toFixed(2), 'wins', (wins / +n * 100).toFixed(1) + '%', 'hands won', (all / +n * 100).toFixed(0) + '%', 'avg fan', (fan / all).toFixed(1));
