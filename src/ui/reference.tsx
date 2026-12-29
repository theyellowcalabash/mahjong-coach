import { useState } from 'preact/hooks';
import type { FanId } from '../engine/fan.ts';
import { FAN_VALUES } from '../engine/fan.ts';
import { FANS } from '../content/fans.ts';
import { L, tileName } from '../content/i18n.ts';
import type { T } from '../content/i18n.ts';
import { TERMS } from '../content/terms.ts';
import { Seg, TileView, X, useLang, useText } from './bits.tsx';

const GROUPS: [T, number[]][] = [
  [L('{characters}', '{characters}'), [0, 1, 2, 3, 4, 5, 6, 7, 8]], [L('{dots}', '{dots}'), [9, 10, 11, 12, 13, 14, 15, 16, 17]], [L('{bamboo}', '{bamboo}'), [18, 19, 20, 21, 22, 23, 24, 25, 26]],
  [L('{^wind|s}', '{wind}'), [27, 28, 29, 30]], [L('{^dragon|s}', '{dragon}'), [31, 32, 33]], [L('{^flower|s}', '{flower}'), [34, 35, 36, 37, 38, 39, 40, 41]],
];
/** A name in all three forms, the current one first. */
function Names({ zh, py, en }: { zh: string; py: string; en: string }) {
  const lang = useLang(), all = { zh: <span lang="zh-Hans" class="han">{zh}</span>, py: <span>{py}</span>, en: <span>{en}</span> };
  return <span class="names"><strong>{all[lang]}</strong>{(['zh', 'py', 'en'] as const).filter((l) => l !== lang).map((l) => <small key={l}>{all[l]}</small>)}</span>;
}
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function Reference() {
  const [tab, setTab] = useState<'fans' | 'terms' | 'tiles'>('fans'), [q, setQ] = useState(''), tx = useText();
  const hit = (t: { zh: string; py: string; en: string; note?: T }) => { const k = norm(q.trim()); return !k || [t.zh, t.py, t.py.replace(/ /g, ''), t.en, t.note ? tx(t.note) : ''].some((x) => norm(x).includes(k)); };
  const ids = (Object.keys(FAN_VALUES) as FanId[]).filter((id) => hit(FANS[id])), values = [...new Set(ids.map((id) => FAN_VALUES[id]))].sort((a, b) => b - a);
  const flower = hit(TERMS.flower);
  if (flower && !values.includes(1)) values.push(1);
  const terms = Object.entries(TERMS).filter(([, t]) => hit(t));
  return (
    <>
      <section class="felt band stage"><div class="in">
        <h1><X t={L('Reference', '查阅')} /></h1>
        <div class="tools">
          <Seg id="ref" label={tx(L('Section', '分类'))} value={tab} onChange={setTab} options={[{ v: 'fans', t: <X still t={L('Scoring patterns', '番种')} /> }, { v: 'terms', t: <X still t={L('Terms', '术语')} /> }, { v: 'tiles', t: <X still t={L('Tiles', '牌')} /> }]} />
          {tab !== 'tiles' && <input id="search" type="search" value={q} placeholder={tx(L('Search in any language', '可用中文、拼音或英文搜索'))} aria-label={tx(L('Search', '搜索'))} onInput={(e) => setQ(e.currentTarget.value)} />}
        </div>
      </div></section>
      <section class="band"><div class="in">
        {tab === 'fans' && <>
          <p class="soft"><X t={L('Chinese national standard (1998), with the usual value of 5 for one exposed and one concealed kong. A bigger pattern replaces the smaller ones it always contains.', '依据 1998 年国标规则，明暗杠按通行做法计 5 番。大番种必然包含的小番种不再计。')} /></p>
          {values.map((v) => <div class="fanband" key={v}><h2>{v}<small> <X t={L('{fan}', '{fan}')} /></small></h2><dl>{ids.filter((id) => FAN_VALUES[id] === v).map((id) => <div key={id}><dt><Names {...FANS[id]} /></dt><dd><X t={FANS[id].note!} /></dd></div>)}{v === 1 && flower && <div><dt><Names {...TERMS.flower} /></dt><dd><X t={L('Each flower tile. Added after you win; it does not count towards the 8 {fan} minimum.', '每张花牌计 1 番，和牌后再加，不计入起和番。')} /></dd></div>}</dl></div>)}
        </>}
        {tab === 'terms' && <dl class="terms">{terms.map(([k, t]) => <div key={k}><dt><Names {...t} /></dt>{t.note && <dd><X t={t.note} /></dd>}</div>)}</dl>}
        {tab !== 'tiles' && !(tab === 'fans' ? values.length : terms.length) && <p class="empty"><X t={L('Nothing matches that search.', '没有找到匹配的内容。')} /></p>}
        {tab === 'tiles' && GROUPS.map(([t, ts], i) => <div class="tilegroup" key={i}><h2><X t={t} /></h2><ul>{ts.map((x) => <li key={x}><TileView t={x} label={false} /><Names zh={tileName(x, 'zh')} py={tileName(x, 'py')} en={tileName(x, 'en')} /></li>)}</ul></div>)}
      </div></section>
    </>
  );
}
