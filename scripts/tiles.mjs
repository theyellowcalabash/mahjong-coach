// Turns the public-domain tile artwork into one compact set of symbols: node scripts/tiles.mjs <folder with the SVGs>
import { readFileSync, writeFileSync } from 'node:fs';
import { optimize } from 'svgo';
const dir = process.argv[2];
const names = [...[1,2,3,4,5,6,7,8,9].map((n) => `Man${n}`), ...[1,2,3,4,5,6,7,8,9].map((n) => `Pin${n}`), ...[1,2,3,4,5,6,7,8,9].map((n) => `Sou${n}`), 'Ton', 'Nan', 'Shaa', 'Pei', 'Chun', 'Hatsu'];
const out = names.map((n, i) => {
  const r = optimize(readFileSync(`${dir}/${n}.svg`, 'utf8'), {
    multipass: true, floatPrecision: 1,
    plugins: [{ name: 'preset-default', params: { overrides: { cleanupIds: false } } }, 'removeDimensions', 'convertStyleToAttrs', { name: 'cleanupIds', params: { minify: true } }, { name: 'prefixIds', params: { prefix: `t${i}`, delim: '-' } }],
  }).data;
  const m = r.match(/<svg([^>]*)>([\s\S]*)<\/svg>/);
  const vb = (m[1].match(/viewBox="([^"]+)"/) || [])[1] ?? '0 0 300 400';
  return [vb, m[2]];
});
writeFileSync(new URL('../assets/tiles.json', import.meta.url), JSON.stringify(out));
console.log(out.map((o, i) => names[i] + ' ' + o[0] + ' ' + o[1].length).join('\n'));
