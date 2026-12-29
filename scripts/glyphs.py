"""Turns the characters on the tiles into plain outlines, so a tile theme looks the same on every device.

    pip install fonttools
    python scripts/glyphs.py <checkout of github.com/google/fonts>

Writes assets/glyphs.json: theme -> character -> SVG path, 400 units to the em, centred on 0,0.
"""
import json, pathlib, sys
from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FONTS = {
    'classic': ('lxgwwenkaitc/LXGWWenKaiTC-Bold.ttf', None),  # flowers only; the rest is drawn artwork
    'brush': ('mashanzheng/MaShanZheng-Regular.ttf', None),   # has simplified characters only
    'print': ('notoseriftc/NotoSerifTC[wght].ttf', 800),
    'poster': ('zcoolqingkehuangyou/ZCOOLQingKeHuangYou-Regular.ttf', None),
    'doodle': ('hachimarupop/HachiMaruPop-Regular.ttf', None),
    'bold': ('notosanstc/NotoSansTC[wght].ttf', 900),
}
FLOWERS, NUMBERS, REST = '春夏秋冬梅蘭竹菊1234', '一二三四五六七八九', '萬東南西北中發'
SIMPLE = str.maketrans('萬東發蘭', '万东发兰')
EM = 400


class Compact(BasePen):
    """Whole-number, relative path commands."""
    def __init__(self, glyphs, k, dx, dy):
        super().__init__(glyphs)
        self.k, self.dx, self.dy, self.out, self.at, self.last = k, dx, dy, [], (0, 0), ''

    def p(self, pt):
        return round((pt[0] - self.dx) * self.k), round((self.dy - pt[1]) * self.k)

    def put(self, cmd, *pts):
        x0, y0 = self.at
        nums = [n for x, y in pts for n in (x - x0, y - y0)]
        if cmd == 'l' and nums == [0, 0]: return
        if cmd == 'l' and nums[1] == 0: cmd, nums = 'h', nums[:1]
        elif cmd == 'l' and nums[0] == 0: cmd, nums = 'v', nums[1:]
        s = ''.join((' ' if i and n >= 0 else '') + str(n) for i, n in enumerate(nums))
        self.out.append(s if cmd == self.last and s[0] == '-' else ' ' + s if cmd == self.last else cmd + s)
        self.last, self.at = cmd, pts[-1]

    def _moveTo(self, pt):
        x, y = self.p(pt)
        self.out.append(f'M{x} {y}'); self.at, self.last = (x, y), 'M'

    def _lineTo(self, pt): self.put('l', self.p(pt))
    def _qCurveToOne(self, a, b): self.put('q', self.p(a), self.p(b))
    def _curveToOne(self, a, b, c): self.put('c', self.p(a), self.p(b), self.p(c))
    def _closePath(self): self.out.append('z'); self.last = 'z'


root, result = pathlib.Path(sys.argv[1]) / 'ofl', {}
for theme, (path, weight) in FONTS.items():
    font = TTFont(root / path)
    if weight: font = instantiateVariableFont(font, {'wght': weight})
    names, glyphs, upm = font.getBestCmap(), font.getGlyphSet(), font['head'].unitsPerEm
    chars = FLOWERS if theme == 'classic' else FLOWERS + NUMBERS + REST
    result[theme] = {}
    for ch in chars:
        real = ch if ord(ch) in names else ch.translate(SIMPLE)
        glyph, box = glyphs[names[ord(real)]], BoundsPen(glyphs)
        glyph.draw(box)
        x0, y0, x1, y1 = box.bounds
        pen = Compact(glyphs, EM / upm, (x0 + x1) / 2, (y0 + y1) / 2)
        glyph.draw(pen)
        result[theme][ch] = ''.join(pen.out)
    print(theme, sum(map(len, result[theme].values())), 'bytes', '(simplified)' if ord('萬') not in names else '')
out = pathlib.Path(__file__).parent.parent / 'assets' / 'glyphs.json'
out.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
