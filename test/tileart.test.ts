import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOTS, SKINS, STICKS, faces, skinOf } from '../src/ui/tileart.ts';

test('every tile theme draws all 42 tiles, each different', () => {
  for (const { id } of SKINS) {
    const all = faces(id);
    assert.equal(all.length, 42, id);
    all.forEach(([vb, body], i) => {
      assert.match(vb, /^[-\d.]+ [-\d.]+ [\d.]+ [\d.]+$/, `${id} ${i}`);
      assert.ok(body.length > 40 && !/undefined|NaN|<text/.test(body), `${id} ${i}`);
    });
    assert.equal(new Set(all.map((x) => x[1])).size, 42, id);
  }
});

test('counts are right, and tiles the rules call reversible or all green are drawn so', () => {
  const turned = (at: readonly (readonly [number, number, ...unknown[]])[]) => at.every(([x, y]) => at.some(([u, v]) => u === 300 - x && v === 400 - y));
  DOTS.forEach((d, i) => { assert.equal(d.at.length, i + 1); assert.equal(turned(d.at), [1, 2, 3, 4, 5, 8, 9].includes(i + 1), `${i + 1} dots`); });
  STICKS.forEach((d, i) => {
    assert.equal(d.at.length, i + 2);
    assert.equal(turned(d.at), [2, 4, 5, 6, 8, 9].includes(i + 2), `${i + 2} bamboo`);
    assert.equal(d.at.every((x) => x[2] === 'g'), [2, 3, 4, 6, 8].includes(i + 2), `${i + 2} bamboo green`);
  });
});

test('an unknown saved theme falls back to the classic one', () => { assert.equal(skinOf('nope'), 'classic'); assert.equal(skinOf('bold'), 'bold'); });
