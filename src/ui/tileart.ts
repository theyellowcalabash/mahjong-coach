/** Tile faces. 万 饼 条 winds 中 发 are from FluffyStuff/riichi-mahjong-tiles (public domain, CC0); 白 and the flowers are drawn here. */
import art from '../../assets/tiles.json';

const FLOWERS: [string, string][] = [['春', '#c8322b'], ['夏', '#1d7a4f'], ['秋', '#b8741a'], ['冬', '#2457a5'], ['梅', '#c8322b'], ['兰', '#2457a5'], ['竹', '#1d7a4f'], ['菊', '#b8741a']];
const petals = (c: string) => [0, 72, 144, 216, 288].map((a) => `<ellipse cx="150" cy="222" rx="34" ry="52" fill="${c}" opacity=".85" transform="rotate(${a} 150 280)"/>`).join('') + '<circle cx="150" cy="280" r="24" fill="#f2c14e"/>';
export function spriteMarkup(): string {
  const sym = (i: number, vb: string, body: string) => `<symbol id="tile-${i}" viewBox="${vb}">${body}</symbol>`;
  return (art as string[][]).map(([vb, b], i) => sym(i, vb, b)).join('')
    + sym(33, '0 0 300 400', '<rect x="52" y="62" width="196" height="276" rx="10" fill="none" stroke="#2457a5" stroke-width="16"/><rect x="82" y="92" width="136" height="216" rx="6" fill="none" stroke="#2457a5" stroke-width="7"/>')
    + FLOWERS.map(([ch, c], i) => sym(34 + i, '0 0 300 400', petals(c) + `<text x="150" y="150" font-size="118" font-weight="700" text-anchor="middle" fill="${c}" font-family="'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif">${ch}</text><text x="252" y="80" font-size="60" font-weight="700" text-anchor="middle" fill="${c}" font-family="Rubik,sans-serif">${(i % 4) + 1}</text>`)).join('');
}
