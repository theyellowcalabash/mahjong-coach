"""Compares this engine's scores with PyMahjongGB, an independent calculator (pip install PyMahjongGB).

  node scripts/crosscheck/hands.ts 20000 1 | python scripts/crosscheck/compare.py
  ... | python scripts/crosscheck/compare.py --save 600 > test/data/scored-hands.json

One difference is expected: PyMahjongGB adds 三同刻 to 清幺九, which the standard rules out.
"""
import collections, json, sys
from MahjongGB import MahjongFanCalculator

keep = int(sys.argv[2]) if '--save' in sys.argv else 0
code = lambda t: 'WBT'[t // 9] + str(t % 9 + 1) if t < 27 else 'F%d' % (t - 26) if t < 31 else 'J%d' % (t - 30)
kind = {'chow': 'CHI', 'pung': 'PENG', 'kong': 'GANG'}
n = same = known = 0
bad, saved, seen = [], [], collections.Counter()
for line in sys.stdin:
    d = json.loads(line); n += 1
    pack = tuple((kind[m['type']], code(m['tile'] + (m['type'] == 'chow')), 0 if m.get('concealed') else 1) for m in d['melds'])
    hand = list(d['tiles']); hand.remove(d['win'])
    res = MahjongFanCalculator(pack, tuple(map(code, hand)), code(d['win']), 0, d['self'], d['lastOfKind'], d['kong'], d['lastTile'], d['seatWind'], d['roundWind'], True)
    total, names = sum(x[0] * x[1] for x in res), {x[2] for x in res}
    if '清幺九' in names and '三同刻' in names and d['s']['total'] == total - 16: known += 1; continue
    if total != d['s']['total']: bad.append((d, total)); continue
    same += 1
    # Prefer hands that show patterns not yet well covered
    if len(saved) < keep and (min(seen[x] for x in names) < 8 or n % 40 == 0):
        saved.append({k: d[k] for k in ('tiles', 'melds', 'win', 'self', 'lastOfKind', 'kong', 'lastTile', 'seatWind', 'roundWind')} | {'total': total}); seen.update(names)
print(f'{n} hands: {same} agree, {known} differ only by the expected rule, {len(bad)} disagree; {len(seen)} patterns in the saved set', file=sys.stderr)
for d, total in bad[:5]: print(total, json.dumps(d, ensure_ascii=False), file=sys.stderr)
if keep: print('[\n' + ',\n'.join(json.dumps(x, separators=(',', ':')) for x in saved) + '\n]')
