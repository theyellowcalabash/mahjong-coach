import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, LEVELS } from '../src/content/course.ts';
import { DRILL_SIZE, POOLS, drawDrill, remember } from '../src/content/questions.ts';
import { FANS } from '../src/content/fans.ts';
import { TERMS } from '../src/content/terms.ts';
import { plain } from '../src/content/i18n.ts';
import type { Lang, T } from '../src/content/i18n.ts';
import { FAN_VALUES, score } from '../src/engine/fan.ts';
import { efficientDiscard } from '../src/ai/bots.ts';
import { ALL_SHAPES, needsUnconnected } from '../src/engine/needs.ts';
import { parse, toCounts } from '../src/engine/tiles.ts';

const LANGS: Lang[] = ['zh', 'py', 'en'];
const texts = (x: unknown, out: T[] = []): T[] => {
  if (x && typeof x === 'object') {
    if ('en' in x && 'zh' in x && typeof (x as T).en === 'string' && !('py' in x)) out.push(x as T);
    else for (const v of Object.values(x)) texts(v, out);
  }
  return out;
};
const readable = (t: T) => { for (const l of LANGS) { const s = plain(t, l); assert.ok(s.length > 0); assert.doesNotMatch(s, /[{}@]|\*\*|undefined|\[[1-9ESWNCFP]/, s); } };

test('every lesson text renders in all three language modes', () => { for (const t of [...texts(LEVELS), ...texts(FANS), ...texts(TERMS)]) readable(t); });
test('Chinese text is Chinese and English text is not', () => {
  for (const t of texts(LEVELS)) { assert.match(plain(t, 'zh'), /[一-鿿]/); assert.doesNotMatch(plain(t, 'en'), /[一-鿿]/, t.en); }
});
test('every pattern has a name in each language', () => { for (const id of Object.keys(FAN_VALUES)) { const f = FANS[id as keyof typeof FANS]; assert.ok(f.zh && f.py && f.en, id); } });
test('every lesson has a drill', () => { for (const l of LESSONS) assert.ok(POOLS[l.id], l.id); });

test('drills: valid questions, and no repeats across eight attempts at each lesson beyond the rule bank', () => {
  for (const l of LESSONS) {
    let seen: string[] = []; const generated = new Set<string>();
    for (let attempt = 0; attempt < 8; attempt++) {
      const d = drawDrill(l.id, seen, attempt * 77 + 5);
      assert.equal(d.length, DRILL_SIZE, l.id);
      assert.equal(new Set(d.map((x) => x.id)).size, DRILL_SIZE);
      for (const q of d) {
        [q.prompt, q.explain, ...q.options.map((o) => o.text).filter((x): x is T => !!x)].forEach(readable);
        assert.ok(q.answer.length > 0 && q.answer.every((a) => a >= 0 && a < q.options.length), q.id);
        assert.ok(q.options.length > q.answer.length, q.id);
        if (q.kind === 'choice') assert.equal(q.answer.length, 1);
        if (q.kind !== 'hand') assert.equal(new Set(q.options.map((o) => JSON.stringify(o))).size, q.options.length, 'duplicate options in ' + q.id + JSON.stringify(q.options));
      }
      const overlap = d.filter((x) => seen.includes(x.id));
      if (attempt === 1) assert.equal(overlap.length, 0, `${l.id} repeated a question on the second attempt`);
      d.forEach((x) => generated.add(x.id));
      seen = remember(seen, d);
    }
    assert.ok(generated.size >= 38, `${l.id} pool too small: ${generated.size}`);
  }
});

const sc = (hand: string, win: string, selfDraw = false) => score({ hand: toCounts(parse(hand)), melds: [], winTile: parse(win)[0], selfDraw, seatWind: 1, roundWind: 0 })!;
test('worked examples in the lessons are right', () => {
  assert.equal(sc('234m234p234s678p55s', '6p').total, 14);
  assert.deepEqual(sc('14m258p36sESWNCFP', 'E').lines.map((l) => l.id), ['greaterHonorsKnitted']);
  assert.equal(sc('147m258p369sESWCF', 'E').total, 24);
  assert.equal(sc('147m28p369sESWNCF', 'E').total, 12);
  assert.equal(needsUnconnected(toCounts(parse('147m28p369sESWNCF'))), 0);
  assert.equal(sc('22m55m99m33p88sSSCC', 'C').lines[0].id, 'sevenPairs');
  const h = toCounts(parse('234m567p78p44s69sEP'));
  const best = efficientDiscard({ hand: h, melds: [], unseen: h.map((n) => 4 - n), unseenTotal: 122, left: 70, rules: { shapes: ALL_SHAPES, minFan: 0, flowers: false, scoring: false }, seat: 0, seatWind: 0, roundWind: 0, visible: h.map(() => 0), opponents: [] });
  assert.ok([27, 33].includes(best.tile), 'lesson says to throw an honor, engine says ' + best.tile);
});
