/**
 * Tile faces, in several themes. Each theme takes its characters from a different font, stored as outlines
 * (scripts/glyphs.py), and draws dots, bamboo, 白 and flowers to match.
 * The classic 万 饼 条 winds 中 发 are from FluffyStuff/riichi-mahjong-tiles (public domain, CC0).
 */
import art from '../../assets/tiles.json' with { type: 'json' };
import glyphs from '../../assets/glyphs.json' with { type: 'json' };
import { L } from '../content/i18n.ts';
import type { T } from '../content/i18n.ts';

export type Skin = 'classic' | 'brush' | 'print' | 'poster' | 'doodle' | 'bold';
export const SKINS: { id: Skin; t: T; about: T }[] = [
  { id: 'classic', t: L('Classic', '经典'), about: L('Regular script, as carved on most sets.', '楷书刻字，最常见的牌面。') },
  { id: 'brush', t: L('Brush', '毛笔'), about: L('Ink strokes. Uses the simplified 万, 东 and 发.', '毛笔墨迹，用简体的万、东、发。') },
  { id: 'print', t: L('Book print', '宋体'), about: L('The sharp, upright letters of printed books.', '书籍印刷用的宋体字，横细竖粗。') },
  { id: 'poster', t: L('Poster', '招贴'), about: L('Tall letters from old shop signs and film posters.', '老招牌、电影海报上的美术字。') },
  { id: 'doodle', t: L('Felt pen', '彩笔'), about: L('Round handwriting, coloured in.', '圆圆的手写字，涂上颜色。') },
  { id: 'bold', t: L('Bold', '粗黑'), about: L('Heavy letters and plain shapes, the easiest to read when small.', '粗黑体配简洁图形，小尺寸也最易辨认。') },
];
export const skinOf = (s: string): Skin => (SKINS.some((x) => x.id === s) ? (s as Skin) : 'classic');

/* ---------- shapes ---------- */

type Hue = 'k' | 'r' | 'g' | 'b' | 'y';
type Ink = Record<Hue, string>;
type At = [x: number, y: number, hue: Hue, turn?: number];

/** Where each dot goes. Tiles counted as reversible (1234589) keep their layout when turned round. */
export const DOTS: { r: number; at: At[] }[] = [
  { r: 104, at: [[150, 200, 'r']] },
  { r: 76, at: [[150, 108, 'g'], [150, 292, 'b']] },
  { r: 58, at: [[76, 86, 'b'], [150, 200, 'r'], [224, 314, 'g']] },
  { r: 58, at: [[84, 104, 'b'], [216, 104, 'g'], [84, 296, 'g'], [216, 296, 'b']] },
  { r: 51, at: [[76, 88, 'b'], [224, 88, 'g'], [150, 200, 'r'], [76, 312, 'g'], [224, 312, 'b']] },
  { r: 50, at: [[90, 72, 'g'], [210, 72, 'g'], [90, 208, 'r'], [210, 208, 'r'], [90, 324, 'r'], [210, 324, 'r']] },
  { r: 43, at: [[60, 58, 'g'], [150, 94, 'g'], [240, 130, 'g'], [96, 232, 'r'], [204, 232, 'r'], [96, 334, 'r'], [204, 334, 'r']] },
  { r: 43, at: [58, 153, 247, 342].flatMap((y): At[] => [[94, y, 'b'], [206, y, 'b']]) },
  { r: 41, at: ([[76, 'g'], [200, 'r'], [324, 'b']] as const).flatMap(([y, c]): At[] => [[56, y, c], [150, y, c], [244, y, c]]) },
];
/** Bamboo 2 to 9; the 1 is a bird. Only 5, 7 and 9 have red, since All Green allows 2, 3, 4, 6 and 8. 245689 are reversible. */
export const STICKS: { h: number; at: At[] }[] = [
  { h: 156, at: [[150, 110, 'g'], [150, 290, 'g']] },
  { h: 156, at: [[150, 110, 'g'], [88, 290, 'g'], [212, 290, 'g']] },
  { h: 156, at: [[88, 110, 'g'], [212, 110, 'g'], [88, 290, 'g'], [212, 290, 'g']] },
  { h: 150, at: [[62, 108, 'g'], [238, 108, 'g'], [150, 200, 'r'], [62, 292, 'g'], [238, 292, 'g']] },
  { h: 156, at: [110, 290].flatMap((y): At[] => [[60, y, 'g'], [150, y, 'g'], [240, y, 'g']]) },
  { h: 108, at: [[150, 72, 'r'], ...[202, 326].flatMap((y): At[] => [[60, y, 'g'], [150, y, 'g'], [240, y, 'g']])] },
  { h: 150, at: [[40, 108, 'g'], [112, 112, 'g', -29], [188, 112, 'g', 29], [260, 108, 'g'], [40, 292, 'g'], [112, 288, 'g', 29], [188, 288, 'g', -29], [260, 292, 'g']] },
  { h: 108, at: [74, 200, 326].flatMap((y): At[] => [[60, y, 'g'], [150, y, 'r'], [240, y, 'g']]) },
];

interface Look {
  ink: Ink;
  /** Colours for characters where the fills would be too pale. */
  text?: Partial<Ink>;
  /** Centre and em size of the number and of 萬, then em sizes for the winds and dragons. */
  num: [y: number, em: number]; wan: [y: number, em: number]; wind: number; dragon: number;
  /** Extra outline that thickens a thin font. */
  fat?: number;
  /** Drawn around 0,0. `turn` points away from the middle of the tile, so uneven shapes stay reversible. */
  dot(r: number, c: string, i: Ink, turn: number): string;
  /** Upright, drawn around 0,0. */
  stick(h: number, c: string, i: Ink): string;
  bird(i: Ink): string;
  white(i: Ink): string;
  petal: string;
}
const circle = (r: number, fill: string, more = '') => `<circle r="${r.toFixed(1)}" fill="${fill}"${more}/>`;
const ring = (r: number, w: number, c: string) => circle(r, 'none', ` stroke="${c}" stroke-width="${w.toFixed(1)}"`);
const path = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const line = (d: string, c: string, w: number, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const box = (w: number, h: number, r: number, fill: string, more = '') => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${more}/>`;
const round = (n: number, f: (a: number) => string) => Array.from({ length: n }, (_, i) => f((360 / n) * i)).join('');
const move = (x: number, y: number, body: string, turn = 0) => `<g transform="translate(${x} ${y})${turn ? ` rotate(${turn})` : ''}">${body}</g>`;

const FACE: Record<Exclude<Skin, 'classic'>, Look> = {
  brush: {
    ink: { k: '#231f1e', r: '#b5302a', g: '#2b6a48', b: '#2a4468', y: '#c98b2b' }, text: { y: '#96621a' },
    num: [98, 222], wan: [296, 225], wind: 305, dragon: 315,
    dot: (r, c, i, turn) => `<g transform="rotate(${turn})">${path(`M${-r} 0A${r} ${r} 0 1 1 ${r} 0A${r} ${r} 0 1 1 ${-r} 0M${-r * .74} 0A${r * .66} ${r * .66} 0 1 0 ${r * .58} 0A${r * .66} ${r * .66} 0 1 0 ${-r * .74} 0`, c, ' fill-rule="evenodd"')}</g>${circle(r * .22, c === i.r ? i.k : i.r)}`,
    stick: (h, c) => { const d = `M-17 ${-h / 2 + 8}C-5 ${-h / 2 - 7} 21 ${-h / 2 - 3} 20 ${-h / 2 + 14}C18 ${-h * .3} 13 ${-h * .18} 19 -8C12 1 -12 1 -18 -7C-12 ${-h * .18} -11 ${-h * .32} -17 ${-h / 2 + 8}Z`; return path(d, c) + path(d, c, ' transform="rotate(180)"'); },
    bird: (i) => line('M176 262Q214 300 226 372M190 246Q242 280 268 346M160 270Q176 316 178 366', i.g, 17)
      + path('M66 112C70 70 116 50 146 72C178 96 168 134 190 170C214 206 224 246 194 270C160 298 104 280 84 232C68 194 92 168 84 146C80 134 66 130 66 112Z', i.k)
      + path('M122 178C160 170 214 206 216 262C176 262 132 236 122 178Z', i.r) + path('M74 96L24 112L74 126Z', i.y) + circle(8, '#fffdf6', ' cx="106" cy="100"')
      + line('M118 60Q112 34 92 24M134 62Q136 36 124 20', i.r, 11) + line('M128 280L118 336M118 336L92 346M118 336L136 350', i.k, 9),
    white: (i) => line('M54 70Q150 58 246 66Q252 200 244 334Q150 344 58 336Q48 200 56 82', i.b, 17),
    petal: 'M0 -14C-34 -30 -34 -72 -4 -80C30 -84 38 -34 0 -14Z',
  },
  print: {
    ink: { k: '#1f1b18', r: '#a8231c', g: '#1d5b40', b: '#27356b', y: '#8a5a12' },
    num: [98, 178], wan: [292, 196], wind: 250, dragon: 255,
    dot: (r, c, i) => ring(r * .93, r * .13, c) + round(8, (a) => `<ellipse cy="${(-r * .5).toFixed(1)}" rx="${(r * .13).toFixed(1)}" ry="${(r * .22).toFixed(1)}" fill="${c}" transform="rotate(${a})"/>`) + circle(r * .19, c === i.r ? i.k : i.r),
    stick: (h, c) => box(18, h, 0, c) + [-1, 1].map((k) => path(`M-26 ${-h / 2 + 11}L-9 ${-h / 2}H9L26 ${-h / 2 + 11}ZM-26 0L-9 -8H9L26 0Z`, c, k > 0 ? ' transform="rotate(180)"' : '')).join(''),
    bird: (i) => ['M190 258Q236 280 262 356Q212 338 178 284Z', 'M168 270Q198 310 202 378Q160 340 146 282Z'].map((d) => path(d, i.g)).join('')
      + path('M64 112C70 70 116 50 146 72C178 96 168 134 190 170C214 206 224 246 194 270C160 298 104 280 84 232C68 194 92 168 84 146C80 134 64 130 64 112Z', '#fffdf6', ` stroke="${i.k}" stroke-width="11" stroke-linejoin="round"`)
      + path('M120 176C158 168 206 200 210 254C170 256 128 230 120 176Z', i.r) + line('M136 188Q176 200 196 244M130 206Q152 230 184 246', '#fffdf6', 6)
      + path('M70 96L18 114L72 128Z', i.k) + circle(8, i.k, ' cx="106" cy="102"') + line('M104 152Q122 162 140 150M96 178Q104 184 112 180', i.k, 6)
      + path('M108 62C100 36 112 22 128 14C124 34 142 36 144 20C158 34 152 54 140 68Z', i.r) + line('M126 284V340M126 340H96M126 340L140 350', i.k, 9),
    white: (i) => `<rect x="46" y="56" width="208" height="288" fill="none" stroke="${i.b}" stroke-width="14"/><rect x="70" y="80" width="160" height="240" fill="none" stroke="${i.b}" stroke-width="5"/>`,
    petal: 'M0 -12C-26 -30 -32 -58 -14 -78L0 -66L14 -78C32 -58 26 -30 0 -12Z',
  },
  poster: {
    ink: { k: '#1d2b4a', r: '#d2402b', g: '#0d7566', b: '#1d2b4a', y: '#eba92f' }, text: { y: '#a5660a' },
    num: [98, 180], wan: [294, 188], wind: 300, dragon: 305,
    dot: (r, c, i) => circle(r, c) + circle(r * .66, '#fff4de') + circle(r * .44, c === i.r ? i.k : i.y) ,
    stick: (h, c) => box(40, h, 7, c) + box(40, 8, 0, '#fff4de') + box(7, h - 36, 3, '#fff4de', ' opacity=".55"'),
    bird: (i) => `<rect x="150" y="226" width="32" height="150" rx="16" fill="${i.g}"/><rect x="182" y="226" width="32" height="122" rx="16" fill="${i.y}"/><rect x="214" y="226" width="32" height="94" rx="16" fill="${i.g}"/>`
      + path('M58 98A46 46 0 0 1 150 98V146A96 96 0 0 1 246 242H154A96 96 0 0 1 58 146Z', i.k) + path('M112 160H140A82 82 0 0 1 222 242H194A82 82 0 0 1 112 160Z', i.r)
      + path('M58 82V118L16 100Z', i.y) + circle(11, '#fff4de', ' cx="96" cy="94"') + path('M104 52A24 24 0 0 1 128 28A24 24 0 0 1 152 52Z', i.r)
      + `<rect x="98" y="232" width="12" height="104" fill="${i.k}"/><rect x="70" y="330" width="56" height="12" rx="6" fill="${i.k}"/>`,
    white: (i) => `<rect x="40" y="50" width="220" height="300" rx="34" fill="none" stroke="${i.k}" stroke-width="20"/><rect x="74" y="84" width="152" height="232" rx="14" fill="none" stroke="${i.y}" stroke-width="10"/>`,
    petal: 'M0 0L-30 -52A34 34 0 0 1 30 -52Z',
  },
  doodle: {
    ink: { k: '#37314a', r: '#ff8f95', g: '#83dba6', b: '#8cc8ff', y: '#ffd666' }, text: { r: '#d2364f', g: '#15804a', b: '#2f6fc0', y: '#a86a00' },
    num: [106, 190], wan: [286, 200], wind: 258, dragon: 262, fat: 16,
    dot: (r, c, i) => circle(r - 4, c, ` stroke="${i.k}" stroke-width="8"`) + circle(r * .36, '#fffdf8', ` stroke="${i.k}" stroke-width="7"`),
    stick: (h, c, i) => box(40, h - 6, 19, c, ` stroke="${i.k}" stroke-width="8"`) + line('M-18 0H18', i.k, 8),
    bird: (i) => line('M116 306V350M96 356H128M184 306V350M172 356H204', i.k, 9) + line('M150 98Q140 66 118 62M150 98Q154 58 176 50', i.k, 9)
      + circle(100, i.y, ` cx="150" cy="206" stroke="${i.k}" stroke-width="9"`) + circle(17, i.r, ' cx="88" cy="214"') + circle(17, i.r, ' cx="212" cy="214"')
      + circle(10, i.k, ' cx="112" cy="180"') + circle(10, i.k, ' cx="188" cy="180"') + path('M130 196H170L150 226Z', '#ff9f4a', ` stroke="${i.k}" stroke-width="8" stroke-linejoin="round"`)
      + path('M50 212Q18 230 26 262Q52 262 66 244Z', i.g, ` stroke="${i.k}" stroke-width="8" stroke-linejoin="round"`) + path('M250 212Q282 230 274 262Q248 262 234 244Z', i.g, ` stroke="${i.k}" stroke-width="8" stroke-linejoin="round"`),
    white: (i) => `<rect x="48" y="58" width="204" height="284" rx="44" fill="#eaf5ff" stroke="${i.k}" stroke-width="9" stroke-dasharray="34 20" stroke-linecap="round"/>`,
    petal: 'M0 -10C-44 -20 -40 -78 0 -78C40 -78 44 -20 0 -10Z',
  },
  bold: {
    ink: { k: '#111111', r: '#cf0a1d', g: '#006b38', b: '#0a4bb0', y: '#9a5200' },
    num: [108, 218], wan: [300, 165], wind: 262, dragon: 266,
    dot: (r, c) => circle(r, c) + circle(r * .36, '#ffffff'),
    stick: (h, c) => box(44, h, 10, c) + box(44, 12, 0, '#ffffff'),
    bird: (i) => path('M160 214L262 268V366L222 340L200 380L176 338L140 280Z', i.g)
      + path('M58 116C58 72 100 48 138 62C176 76 178 118 196 158C222 210 226 262 190 286C146 312 86 288 72 236C60 192 82 170 76 148C70 138 58 134 58 116Z', i.g)
      + path('M66 92L10 114L66 134Z', i.r) + circle(13, '#ffffff', ' cx="104" cy="104"') + line('M118 176Q124 236 184 246', '#ffffff', 15)
      + `<rect x="112" y="280" width="18" height="76" fill="${i.r}"/><rect x="78" y="344" width="66" height="18" rx="4" fill="${i.r}"/>`,
    white: (i) => `<rect x="44" y="54" width="212" height="292" rx="14" fill="none" stroke="${i.b}" stroke-width="32"/>`,
    petal: 'M0 -8C-46 -22 -40 -80 0 -80C40 -80 46 -22 0 -8Z',
  },
};

/* ---------- faces ---------- */

const FLOWERS: [string, Hue][] = [['春', 'r'], ['夏', 'g'], ['秋', 'y'], ['冬', 'b'], ['梅', 'r'], ['蘭', 'b'], ['竹', 'g'], ['菊', 'y']];
const OLD: Ink = { k: '#222222', r: '#c8322b', g: '#1d7a4f', b: '#2457a5', y: '#b8741a' };
const outline = (skin: Skin, ch: string) => (glyphs as Record<Skin, Record<string, string>>)[skin][ch];
const letter = (skin: Skin, ch: string, x: number, y: number, em: number, fill: string, fat = 0) => path(outline(skin, ch), fill, `${fat ? ` stroke="${fill}" stroke-width="${fat}" stroke-linejoin="round" stroke-linecap="round"` : ''} transform="translate(${x} ${y}) scale(${(em / 400).toFixed(3)})"`);
const away = (x: number, y: number) => (x === 150 && y === 200 ? 0 : Math.round((Math.atan2(y - 200, x - 150) * 180) / Math.PI));

/** The 42 faces of a theme, as [viewBox, drawing], in tile order. */
export function faces(skin: Skin): [string, string][] {
  const full = (body: string): [string, string] => ['0 0 300 400', body];
  if (skin === 'classic') {
    const petals = (c: string) => round(5, (a) => `<ellipse cx="150" cy="222" rx="34" ry="52" fill="${c}" opacity=".85" transform="rotate(${a} 150 280)"/>`) + '<circle cx="150" cy="280" r="24" fill="#f2c14e"/>';
    return [...(art as [string, string][]),
      full('<rect x="52" y="62" width="196" height="276" rx="10" fill="none" stroke="#2457a5" stroke-width="16"/><rect x="82" y="92" width="136" height="216" rx="6" fill="none" stroke="#2457a5" stroke-width="7"/>'),
      ...FLOWERS.map(([ch, h], i) => full(petals(OLD[h]) + letter(skin, ch, 138, 104, 148, OLD[h]) + letter(skin, String((i % 4) + 1), 256, 62, 84, OLD[h])))];
  }
  const f = FACE[skin], ink = f.ink, pen = { ...ink, ...f.text };
  const tight = (body: string) => `<g transform="translate(9 12) scale(.94)">${body}</g>`; // room for the corner number
  const write = (ch: string, x: number, y: number, em: number, h: Hue) => letter(skin, ch, x, y, em, pen[h], f.fat);
  return [
    ...[...'一二三四五六七八九'].map((ch) => write(ch, 150, f.num[0], f.num[1], 'k') + write('萬', 150, f.wan[0], f.wan[1], 'r')),
    ...DOTS.map(({ r, at }) => tight(at.map(([x, y, h]) => move(x, y, f.dot(r, ink[h], ink, away(x, y)))).join(''))),
    f.bird(ink),
    ...STICKS.map(({ h: tall, at }) => tight(at.map(([x, y, h, turn]) => move(x, y, f.stick(tall, ink[h], ink), turn)).join(''))),
    ...[...'東南西北'].map((ch) => write(ch, 150, 200, f.wind, 'k')),
    write('中', 150, 200, f.dragon, 'r'), write('發', 150, 200, f.dragon, 'g'), f.white(ink),
    ...FLOWERS.map(([ch, h], i) => move(74, 82, round(5, (a) => path(f.petal, ink[h], ` transform="rotate(${a}) scale(.78)"`)) + circle(13, h === 'y' ? ink.r : ink.y)) + write(String((i % 4) + 1), 228, 82, 130, h) + write(ch, 150, 270, 220, h)),
  ].map(full);
}

const done = new Set<Skin>();
let sprite: SVGSVGElement | null = null;
/** Adds a theme's tiles to the page the first time it is needed. */
export function useSkin(skin: Skin): Skin {
  if (done.has(skin) || typeof document === 'undefined') return skin;
  if (!sprite) {
    const hide = document.createElement('div');
    hide.className = 'sprite'; // out of sight rather than display:none, which breaks gradients in some browsers
    hide.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
    document.body.prepend(hide);
    sprite = hide.firstElementChild as SVGSVGElement;
  }
  sprite.insertAdjacentHTML('beforeend', faces(skin).map(([vb, body], i) => `<symbol id="${skin}-${i}" viewBox="${vb}">${body}</symbol>`).join(''));
  done.add(skin);
  return skin;
}
