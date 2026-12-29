import { render } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { LESSONS } from './content/course.ts';
import { L } from './content/i18n.ts';
import type { Lang } from './content/i18n.ts';
import { LangCtx, Seg, TermCard, TermCtx, TileView, X, useText } from './ui/bits.tsx';
import { Drill, Learn, LessonView } from './ui/learn.tsx';
import { BotPicker, Play, Practice } from './ui/play.tsx';
import { Reference } from './ui/reference.tsx';
import { Review } from './ui/report.tsx';
import { connect, reset, synced, update, useSave } from './ui/store.ts';
import { Table } from './ui/table.tsx';
import { SKINS, useSkin } from './ui/tileart.ts';

const TABS = [['learn', L('Learn', '学习')], ['play', L('Play', '对局')], ['practice', L('Practice', '练习')], ['reference', L('Reference', '查阅')], ['options', L('Options', '选项')]] as const;
const ICON: Record<string, string> = {
  learn: 'M4 5h6a2 2 0 012 2v13a2 2 0 00-2-2H4zM20 5h-6a2 2 0 00-2 2v13a2 2 0 012-2h6z', play: 'M5 4h6v9H5zM13 11h6v9h-6zM14 4h5v4h-5zM5 16h5v4H5z',
  practice: 'M4 20V11M10 20V5M16 20v-7M21 20H3', reference: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L20 20', options: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM9 19.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
};
const hash = () => location.hash.replace(/^#/, '') || 'learn';

/** Shown for each tile theme: 五万, 三饼, 一条, 六条, 东, 中, 发. */
const SAMPLE = [4, 11, 18, 23, 27, 31, 32];
function Options() {
  const s = useSave(), tx = useText(), [sure, setSure] = useState(false);
  return (
    <section class="band options"><div class="in narrow">
      <h1><X t={L('Options', '选项')} /></h1>
      <h2 id="tiles-title"><X t={L('Tiles', '牌面')} /></h2>
      <div class="skins" role="radiogroup" aria-labelledby="tiles-title">
        {SKINS.map((k) => <button key={k.id} id={`skin-${k.id}`} type="button" class="option skin" role="radio" aria-checked={s.skin === k.id} data-skin={k.id} onClick={() => update({ skin: k.id })}>
          <span><b><X still t={k.t} /></b><small><X still t={k.about} /></small></span>
          <span class="tiles" aria-hidden="true">{SAMPLE.map((t) => <TileView key={t} t={t} skin={k.id} label={false} />)}<span class="tile back" /></span>
        </button>)}
      </div>
      <label class="check"><input id="numbers" type="checkbox" checked={s.numbers} onChange={() => update({ numbers: !s.numbers })} /><span><X still t={L('Show a small number or letter in the corner of each tile', '在牌角显示数字或字母')} /></span></label>
      <p class="soft"><X t={L('Winds show E, S, W, N. Dragons show C, F, P, as on sets made for export.', '风牌标 E、S、W、N，中发白标 C、F、P，与外销麻将牌一致。')} /></p>
      <h2><X t={L('Games', '对局')} /></h2>
      <div class="field"><span>{tx(L('Opponents', '对手水平'))}</span><BotPicker id="bot-options" /></div>
      <p class="soft"><X t={L('Relaxed opponents miss chances and take more risks. Solid ones play efficiently and compete for every hand.', '宽松的对手会错过机会、冒险较多；稳健的对手打法高效，每盘都认真争胜。')} /></p>
      <label class="check"><input id="fast" type="checkbox" checked={s.fast} onChange={() => update({ fast: !s.fast })} /><span><X still t={L('Opponents play quickly', '对手快速行牌')} /></span></label>
      <h2><X t={L('Your progress', '学习进度')} /></h2>
      <p><X t={synced() ? L('Saved in this browser and privately in your Claude account for this page.', '已保存在本浏览器，并私密保存在你的 Claude 账户（仅限本页面）。') : L('Saved in this browser only. Clearing site data erases it.', '仅保存在本浏览器，清除网站数据会一并删除。')} /></p>
      {sure ? <div class="confirm"><p><X t={L('Erase all drill results, sessions and the current game? This cannot be undone.', '清除全部练习成绩、对局记录和当前牌局？此操作无法撤销。')} /></p><div class="acts"><button type="button" class="btn red" id="erase" onClick={() => { reset(); setSure(false); }}><X still t={L('Erase everything', '全部清除')} /></button><button type="button" class="btn" onClick={() => setSure(false)}><X still t={L('Keep it', '保留')} /></button></div></div>
        : <button type="button" class="btn" id="reset" onClick={() => setSure(true)}><X still t={L('Start over', '重新开始')} /></button>}
      <span class="host inline"><claude-people /><claude-comment /><claude-share /></span>
      <p class="soft credit"><X t={L('Classic tile faces: FluffyStuff, public domain. Characters in the other themes: Ma Shan Zheng, Noto Serif TC, ZCOOL QingKe HuangYou, Hachi Maru Pop and Noto Sans TC, and LXGW WenKai TC on the classic flowers, all under the SIL Open Font License.', '经典牌面：FluffyStuff，公有领域。其他牌面的文字取自马善政毛笔楷书、Noto Serif TC、站酷庆科黄油体、Hachi Maru Pop、Noto Sans TC，经典花牌取自霞鹜文楷 TC，均以 SIL 开源字体许可证发布。')} /></p>
    </div></section>
  );
}

function View({ at }: { at: string }) {
  const [k, id = ''] = at.split(/-(.*)/);
  const known = LESSONS.some((l) => l.id === id);
  if (k === 'lesson' && known) return <LessonView key={id} id={id} />;
  if (k === 'drill' && known) return <Drill key={id} id={id} />;
  if (k === 'review' && /^\d+$/.test(id)) return <Review key={id} id={+id} />;
  if (at === 'table') return <Table />;
  if (at === 'play') return <Play />;
  if (at === 'practice') return <Practice />;
  if (at === 'reference') return <Reference />;
  if (at === 'options') return <Options />;
  return <Learn />;
}

function App() {
  const s = useSave(), [at, setAt] = useState(hash), [term, setTerm] = useState<string | null>(null), main = useRef<HTMLElement>(null);
  useEffect(() => {
    const f = () => { setAt(hash()); setTerm(null); scrollTo(0, 0); main.current?.focus({ preventScroll: true }); };
    addEventListener('hashchange', f); setAt(hash()); return () => removeEventListener('hashchange', f);
  }, []);
  useEffect(() => { document.documentElement.lang = s.lang === 'zh' ? 'zh-Hans' : 'en'; }, [s.lang]);
  useLayoutEffect(() => { document.documentElement.dataset.skin = s.skin; }, [s.skin]);
  const tab = at === 'table' ? 'play' : at.startsWith('review') ? (s.sessions.some((x) => x.kind === 'free' && at === `review-${x.id}`) ? 'play' : 'practice') : TABS.some(([k]) => k === at) ? at : 'learn';
  const nav = (cls: string) => <nav class={cls} aria-label={s.lang === 'zh' ? '主导航' : 'Main'}>{TABS.map(([k, t]) => <a key={k} href={`#${k}`} aria-current={k === tab ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[k]} /></svg><span><X still t={t} /></span></a>)}</nav>;
  return (
    <LangCtx.Provider value={s.lang}><TermCtx.Provider value={setTerm}>
      <div class={at === 'table' ? 'app playing' : 'app'}>
        <header class="top">
          <a class="brand" href="#learn"><svg viewBox="0 0 30 40" aria-hidden="true"><use href={`#${useSkin(s.skin)}-31`} /></svg><span><X still t={L('Mahjong coach', '麻将教练')} /></span></a>
          {nav('tabs')}
          <Seg<Lang> id="lang" label="Language / 语言" value={s.lang} onChange={(lang) => update({ lang })} options={[{ v: 'zh', t: '中文', lang: 'zh-Hans' }, { v: 'py', t: 'Pīnyīn' }, { v: 'en', t: 'English' }]} />
          <span class="host"><claude-people /><claude-comment /><claude-share /></span>
        </header>
        <main ref={main} tabIndex={-1}><View at={at} /></main>
        {nav('dock')}
      </div>
      {term && <TermCard key={term} k={term} close={() => setTerm(null)} />}
    </TermCtx.Provider></LangCtx.Provider>
  );
}
declare module 'preact' { namespace JSX { interface IntrinsicElements { 'claude-people': {}; 'claude-comment': {}; 'claude-share': {}; } } }

const root = document.getElementById('app')!;
root.textContent = '';
render(<App />, root);
connect();
