import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewHand } from '../src/ai/match.ts';
import { report } from '../src/ai/review.ts';
import { RULES_FULL } from '../src/engine/game.ts';
import type { Player } from './helpers.ts';
import { asCoach, asGentle, play, random } from './helpers.ts';

const rate = (who: Player) => { const x = Array.from({ length: 8 }, (_, i) => reviewHand(play(1200 + i, RULES_FULL, who).h, i)); return report(x.map((y) => y.summary), x.flatMap((y) => y.decisions)); };

test('the feedback report ranks players by how well they play', () => {
  const best = rate(asCoach), mid = rate(asGentle), low = rate(random(5));
  assert.equal(best.accuracy, 1); assert.equal(best.byMistake.length, 0);
  assert.deepEqual(best.you, best.coach);
  assert.ok(mid.accuracy < 0.95 && mid.accuracy > low.accuracy + 0.1, `${mid.accuracy} against ${low.accuracy}`);
  assert.ok(mid.byMistake.reduce((a, m) => a + m.loss, 0) > 0);
  assert.equal(low.worst.length, 5);
  assert.ok(low.worst.every((d, i) => !i || d.loss <= low.worst[i - 1].loss));
  assert.equal(low.byMistake.reduce((a, m) => a + m.count, 0), low.decisions - low.good);
});
