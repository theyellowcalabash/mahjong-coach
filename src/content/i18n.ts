/**
 * Three display modes: Chinese, English with pinyin terms, English with English terms.
 *
 * Text is written once per language. English text marks mahjong terms with {term}; {^term} capitalises
 * and {term|s} makes the English name plural (pinyin has no plural). [5p] shows a small tile and @13 its name.
 */
import type { Tile } from '../engine/tiles.ts';
import { FANS } from './fans.ts';
import { TERMS } from './terms.ts';

export type Lang = 'zh' | 'py' | 'en';
export interface T { en: string; zh: string; }
export const L = (en: string, zh: string): T => ({ en, zh });
export interface Term { zh: string; py: string; en: string; plural?: string; note?: T; }

export const termOf = (key: string): Term => {
  const t = TERMS[key] ?? (FANS as Record<string, Term>)[key];
  if (!t) throw new Error('unknown term ' + key);
  return t;
};
export const termText = (key: string, lang: Lang) => termOf(key)[lang];

export type Piece = ({ k: 'text'; s: string } | { k: 'term'; key: string; s: string } | { k: 'tile'; tile: Tile }) & { bold?: boolean };
const TOKEN = /\{(\^?)([A-Za-z]+)(\|s)?\}|\[([1-9][mps]|[ESWNCFP])\]|(\*\*)|@(\d+)/g;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const tileFrom = (s: string): Tile => (s.length === 2 ? { m: 0, p: 9, s: 18 }[s[1] as 'm']! + +s[0] - 1 : 27 + 'ESWNCFP'.indexOf(s));

export function pieces(t: T, lang: Lang): Piece[] {
  const src = lang === 'zh' ? t.zh : t.en, out: Piece[] = [];
  let at = 0, bold = false;
  const push = (p: Piece) => out.push(bold ? { ...p, bold } : p);
  for (const m of src.matchAll(TOKEN)) {
    if (m.index > at) push({ k: 'text', s: src.slice(at, m.index) });
    if (m[2]) {
      const term = termOf(m[2]);
      let s = term[lang];
      if (lang === 'en' && m[3]) s = term.plural ?? s + 's';
      push({ k: 'term', key: m[2], s: m[1] ? cap(s) : s });
    } else if (m[4]) push({ k: 'tile', tile: tileFrom(m[4]) });
    else if (m[6]) push({ k: 'text', s: tileName(+m[6], lang) });
    else bold = !bold;
    at = m.index + m[0].length;
  }
  if (at < src.length) push({ k: 'text', s: src.slice(at) });
  return out;
}
/** Plain-text version, for labels. */
export const plain = (t: T, lang: Lang): string => pieces(t, lang).map((p) => (p.k === 'tile' ? tileName(p.tile, lang) : p.s)).join('');

const ZH = '一二三四五六七八九', PY = ['yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'];
const SUIT = { zh: ['万', '饼', '条'], py: ['wàn', 'bǐng', 'tiáo'], en: ['Characters', 'Dots', 'Bamboo'] };
const HON = {
  zh: ['东风', '南风', '西风', '北风', '红中', '发财', '白板', '春', '夏', '秋', '冬', '梅', '兰', '竹', '菊'],
  py: ['dōng fēng', 'nán fēng', 'xī fēng', 'běi fēng', 'hóng zhōng', 'fā cái', 'bái bǎn', 'chūn', 'xià', 'qiū', 'dōng', 'méi', 'lán', 'zhú', 'jú'],
  en: ['East', 'South', 'West', 'North', 'Red Dragon', 'Green Dragon', 'White Dragon', 'Spring', 'Summer', 'Autumn', 'Winter', 'Plum', 'Orchid', 'Bamboo flower', 'Chrysanthemum'],
};
export function tileName(t: Tile, lang: Lang): string {
  if (t >= 27) return HON[lang][t - 27];
  const s = (t / 9) | 0, r = t % 9;
  return lang === 'zh' ? ZH[r] + SUIT.zh[s] : lang === 'py' ? `${PY[r]} ${SUIT.py[s]}` : `${r + 1} ${s === 0 ? (r ? 'Characters' : 'Character') : s === 1 ? (r ? 'Dots' : 'Dot') : 'Bamboo'}`;
}
/** Seat names by wind, 0-3. */
export const windName = (w: number, lang: Lang) => (lang === 'zh' ? '东南西北'[w] : lang === 'py' ? ['Dōng', 'Nán', 'Xī', 'Běi'][w] : ['East', 'South', 'West', 'North'][w]);
/** Embeds a tile icon in generated text. */
export const tk = (t: Tile) => (t < 27 ? `[${(t % 9) + 1}${'mps'[(t / 9) | 0]}]` : `[${'ESWNCFP'[t - 27]}]`);
export const tks = (ts: readonly Tile[]) => ts.map(tk).join(' ');
