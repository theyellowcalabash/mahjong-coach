/** Feedback after a session: how good the choices were, what they cost, and what to work on. */
import { useEffect, useState } from 'preact/hooks';
import type { Tile } from '../engine/tiles.ts';
import { toTiles } from '../engine/tiles.ts';
import type { Result } from '../engine/game.ts';
import { signed, why, worth } from '../ai/explain.ts';
import { reviewHand } from '../ai/match.ts';
import type { Decision, HandSummary, Report } from '../ai/review.ts';
import { MISTAKES, report } from '../ai/review.ts';
import type { T } from '../content/i18n.ts';
import { L, tk } from '../content/i18n.ts';
import { LESSONS } from '../content/course.ts';
import { MeldView, Seg, TileView, X, cx, useText } from './bits.tsx';
import { Options, SEATS, doing } from './table.tsx';
import type { Session } from './store.ts';
import { addSession, useSave } from './store.ts';

const cache = new Map<number, Report>();
/** Works through the hands one at a time so the page stays responsive. */
function useReport(s: Session | undefined): { r: Report | null; part: number } {
  const [r, set] = useState<Report | null>(s ? cache.get(s.id) ?? null : null), [part, setPart] = useState(0);
  useEffect(() => {
    if (!s || cache.has(s.id)) return;
    let live = true, i = 0;
    const hands: HandSummary[] = [], ds: Decision[] = [];
    const next = () => {
      if (!live) return;
      const x = reviewHand(s.hands[i], i); hands.push(x.summary); ds.push(...x.decisions); i++;
      setPart(i / s.hands.length);
      if (i < s.hands.length) { setTimeout(next, 16); return; }
      const out = report(hands, ds);
      cache.set(s.id, out); set(out);
      if (s.accuracy < 0) addSession({ ...s, accuracy: out.accuracy, avgLoss: out.avgLoss, decisions: out.decisions, wins: out.you.wins, coachWins: out.coach.wins, chips: out.you.chips, coachChips: out.coach.chips, top: out.byMistake[0]?.id });
    };
    setTimeout(next, 60);
    return () => { live = false; };
  }, [s?.id]);
  return { r, part };
}

/** Win-chance losses are shown in percentage points, chip losses in chips. */
const cost = (x: number, unit: Report['unit']): T => (unit === 'win'
  ? { en: `${(x * 100).toFixed(1)} points of win chance`, zh: `和牌率 ${(x * 100).toFixed(1)} 个百分点` } : { en: `${x.toFixed(1)} chips`, zh: `${x.toFixed(1)} 个筹码` });
const mean = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

export function Review({ id }: { id: number }) {
  const s = useSave().sessions.find((x) => x.id === id), { r, part } = useReport(s);
  if (!s || !s.hands.length) return <section class="band"><div class="in"><p class="empty"><X t={L('This report is no longer stored.', '这份报告已不再保存。')} /></p><a class="btn main" href="#practice"><X still t={L('Practice sessions', '实战练习')} /></a></div></section>;
  if (!r) return (
    <section class="felt band stage"><div class="in narrow">
      <h1><X t={L('Checking your choices', '正在分析你的选择')} /></h1>
      <div class="meter light" role="progressbar" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${part * 100}%` }} /></div>
      <p><X t={{ en: `${Math.round(part * s.hands.length)} of ${s.hands.length} hands replayed`, zh: `已复盘 ${Math.round(part * s.hands.length)} / ${s.hands.length} 盘` }} /></p>
    </div></section>
  );
  return <Full s={s} r={r} />;
}

function Full({ s, r }: { s: Session; r: Report }) {
  const n = r.hands.length, top = r.byMistake[0], total = r.byMistake.reduce((a, m) => a + m.loss, 0), score = r.unit === 'chips';
  const ry = mean(r.hands.map((h) => h.readyYou)), rc = mean(r.hands.map((h) => h.readyCoach));
  const count = (f: (h: HandSummary) => number | null) => r.hands.filter((h) => f(h) !== null).length;
  const num = (x: number | null) => (x === null ? '–' : x.toFixed(1));
  const rows: [T, string, string][] = [
    [L('Hands won', '和牌盘数'), `${r.you.wins} / ${n}`, `${r.coach.wins} / ${n}`],
    [L('Discards that lost the hand', '点炮次数'), String(r.you.dealtIn), String(r.coach.dealtIn)],
    ...(score ? [[L('Chips', '筹码'), signed(r.you.chips), signed(r.coach.chips)] as [T, string, string]] : []),
    [L('Hands that got to {ting}', '{ting}盘数'), `${count((h) => h.readyYou)} / ${n}`, `${count((h) => h.readyCoach)} / ${n}`],
    [L('Average turn when {ting}', '平均几巡{ting}'), num(ry), num(rc)],
    ...(r.helpful.n ? [[L('Helpful tiles left after a discard', '打牌后平均进张'), r.helpful.you.toFixed(1), r.helpful.best.toFixed(1)] as [T, string, string]] : []),
  ];
  const parts: [T, { n: number; good: number }][] = [
    [L('Early, over 56 tiles left', '前期，余牌多于 56 张'), r.byPhase.early], [L('Middle, 29 to 56 left', '中期，余 29 至 56 张'), r.byPhase.middle], [L('Late, 28 or fewer', '后期，余 28 张以下'), r.byPhase.late],
    [L('Discards', '打牌'), r.byKind.discard], [L('Claims: take or pass', '吃碰杠的取舍'), r.byKind.claim],
  ];
  return (
    <article class="report">
      <header class="felt band stage"><div class="in two">
        <div>
          <a class="back" href={s.kind === 'practice' ? '#practice' : '#play'}><X still t={s.kind === 'practice' ? L('Practice sessions', '实战练习') : L('Play', '对局')} /></a>
          <h1><b class="big">{Math.round(r.accuracy * 100)}%</b> <X t={L('good choices', '好选择')} /></h1>
          <p><X t={r.good === r.decisions ? { en: `All ${r.decisions} of your choices matched the coach’s or were just as good.`, zh: `${r.decisions} 次选择全部与教练一致或同样好。` }
            : { en: `${r.good} of your ${r.decisions} choices matched the coach’s or were just as good. The rest gave up ${cost(total, r.unit).en} in all.`, zh: `${r.decisions} 次选择中有 ${r.good} 次与教练一致或同样好，其余共损失${cost(total, r.unit).zh}。` }} /></p>
          {s.helped && <p class="soft"><X t={L('You looked at the best move during this hand, so the score is flattered.', '你在这盘中查看过最佳打法，所以得分偏高。')} /></p>}
        </div>
        <div class="panel vs"><table>
          <thead><tr><th><X t={L('Same deals', '同样的牌')} /></th><th><X t={L('You', '你')} /></th><th><X t={L('Coach', '教练')} /></th></tr></thead>
          <tbody>{rows.map(([t, a, b]) => <tr key={t.en}><td><X t={t} /></td><td>{a}</td><td>{b}</td></tr>)}</tbody>
        </table></div>
      </div></header>

      <section class="band"><div class="in">
        <h2><X t={L('What to work on', '该改进什么')} /></h2>
        {!top ? <p><X t={L('No choice cost you anything worth mentioning. Try more hands, stronger opponents or the official 8 {fan} rules.', '没有明显失误。可以多打几盘，换更强的对手，或改用 8 {fan}起和的正式规则。')} /></p> : <>
          <p class="soft"><X t={r.unit === 'win' ? L('Bars show how much win chance each kind of mistake gave up, added over the session.', '条形表示各类失误在整场中累计损失的和牌率。') : L('Bars show how many expected chips each kind of mistake gave up over the session.', '条形表示各类失误在整场中累计损失的预期筹码。')} /></p>
          <ol class="leaks">{r.byMistake.map((m) => {
            const x = MISTAKES[m.id], lesson = LESSONS.find((l) => l.id === x.lesson)!;
            return (
              <li key={m.id}>
                <div class="row"><h3><X t={x.name} /></h3><span><X t={{ en: `${m.count} ${m.count === 1 ? 'choice' : 'choices'}, ${cost(m.loss, r.unit).en}`, zh: `${m.count} 次，${cost(m.loss, r.unit).zh}` }} /></span></div>
                <span class="track"><i style={{ width: `${Math.max(1, (m.loss / top.loss) * 100)}%` }} /></span>
                <p><X t={x.advice} /> <a href={`#drill-${lesson.id}`}><X still t={{ en: `Drill: ${lesson.title.en}`, zh: `练习：${lesson.title.zh}` }} /></a></p>
              </li>
            );
          })}</ol>
        </>}
      </div></section>

      <section class="band tint"><div class="in">
        <h2><X t={L('Good choices by stage and type', '各阶段与各类选择的表现')} /></h2>
        <div class="phases">{parts.map(([t, p]) => (
          <div class="bar1" key={t.en}><span><X t={t} /></span><span class="track">{p.n > 0 && <i style={{ width: `${(p.good / p.n) * 100}%` }} />}</span><b>{p.n ? `${Math.round((p.good / p.n) * 100)}%` : '–'}<small> {p.good}/{p.n}</small></b></div>
        ))}</div>
      </div></section>

      {r.worst.length > 0 && <section class="band"><div class="in">
        <h2><X t={L('Your costliest choices', '损失最大的选择')} /></h2>
        <div class="worst">{r.worst.map((d, i) => <Costly key={i} d={d} multi={n > 1} />)}</div>
      </div></section>}

      <section class="band tint"><div class="in">
        <h2><X t={L('Hand by hand', '逐盘结果')} /></h2>
        <div class="scroll"><table class="hist">
          <thead><tr><th><X t={L('Hand', '盘')} /></th><th><X t={L('You', '你')} /></th><th><X t={L('Coach, same deal', '教练打同一副牌')} /></th></tr></thead>
          <tbody>{r.hands.map((h, i) => <tr key={i}><td>{i + 1}</td><td><X t={outcome(h.result, score)} /></td><td><X t={outcome(h.coach, score)} /></td></tr>)}</tbody>
        </table></div>
        <p class="note"><X t={L('Results over a few hands are mostly luck. The share of good choices is the better guide to how well you played. The coach is a strong estimate, not a proven optimum, and choices within its margin of error count as good.', '几盘的输赢主要看运气，好选择的比例更能反映水平。教练给出的是较可靠的估算，并非经过证明的最优解；差距在误差范围内的选择都算好选择。')} /></p>
        <div class="acts"><a class="btn main" href={s.kind === 'practice' ? '#practice' : '#play'}><X still t={s.kind === 'practice' ? L('New session', '再练一场') : L('Play again', '再打一盘')} /></a></div>
      </div></section>
    </article>
  );
}

function outcome(x: Result, score: boolean): T {
  const pay = score ? ` (${signed(x.chips[0])})` : '';
  if (x.kind === 'draw') return L('Drawn', '荒牌');
  if (x.winner === 0) return x.selfDraw ? { en: `Won, {zimo}${pay}`, zh: `{zimo}${pay}` } : { en: `Won on a discard${pay}`, zh: `{dianhu}${pay}` };
  if (x.loser === 0) return { en: `Threw the winning tile${pay}`, zh: `点炮${pay}` };
  return { en: `${SEATS[x.winner!].en} won${pay}`, zh: `${SEATS[x.winner!].zh}和牌${pay}` };
}

function Costly({ d, multi }: { d: Decision; multi: boolean }) {
  const [open, setOpen] = useState(false), tx = useText();
  const tiles = toTiles(d.tiles), t = (o: Decision['best']) => (o.choice.t === 'discard' ? o.choice.tile : -1), mine = t(d.chosen), best = t(d.best);
  let a = false, b = false;
  const mark = (x: Tile) => { if (x === mine && !a) { a = true; return 'no'; } if (x === best && !b) { b = true; return 'yes'; } return ''; };
  return (
    <article>
      <div class="row"><h3>{multi && <X t={{ en: `Hand ${d.hand + 1}, `, zh: `第 ${d.hand + 1} 盘，` }} />}<X t={{ en: `${d.left} tiles left`, zh: `余 ${d.left} 张` }} /></h3><span class="cost">−<X t={cost(d.loss, d.unit)} /></span></div>
      {d.offer !== undefined && <p><X t={{ en: `${SEATS[d.from!].en} threw ${tk(d.offer)}.`, zh: `${SEATS[d.from!].zh}打出${tk(d.offer)}。` }} /></p>}
      <div class="tiles picks">{tiles.map((x, i) => <TileView key={i} t={x} cls={mark(x)} />)}{d.melds.map((m, i) => <MeldView key={`m${i}`} m={m} mine />)}</div>
      <div class="pair">
        <div class="no"><small><X t={L('You', '你')} /></small><strong><X t={doing(d.chosen, d.offer)} /></strong><span>{worth(d.chosen.value, d.unit)}</span></div>
        <div class="yes"><small><X t={L('Better', '更好')} /></small><strong><X t={doing(d.best, d.offer)} /></strong><span>{worth(d.best.value, d.unit)}</span></div>
      </div>
      <p><X t={why(d.analysis, d.tiles, d.chosen)} /></p>
      <button type="button" class="quiet" aria-expanded={open} onClick={() => setOpen(!open)}><X still t={open ? L('Hide all options', '收起') : L('Compare all options', '比较所有选择')} /></button>
      {open && <Options a={d.analysis} chosen={d.chosen.choice} />}
      <span class="sr">{tx(MISTAKES[d.mistake!].name)}</span>
    </article>
  );
}

/** Share of good choices, session by session. */
export function Trend({ sessions }: { sessions: Session[] }) {
  // The two sets of rules are scored on different scales, so they are never mixed
  const rated = sessions.filter((s) => s.accuracy >= 0), [unit, setUnit] = useState(rated.at(-1)?.unit ?? 'win'), tx = useText();
  const list = rated.filter((s) => s.unit === unit).slice(-12), both = new Set(rated.map((s) => s.unit)).size > 1;
  const [at, setAt] = useState<number | null>(null);
  const pick = both && <Seg id="trend-rules" label={tx(L('Rules', '规则'))} value={unit} onChange={(u) => { setUnit(u); setAt(null); }} options={[{ v: 'win', t: <X still t={L('Any winning hand', '成牌即和')} /> }, { v: 'chips', t: <X still t={L('Official, 8 {fan}', '国标 8 {fan}起和')} /> }]} />;
  if (list.length < 2) return pick ? <div class="trend">{pick}<p class="soft"><X t={L('The chart starts with the second session under these rules.', '该规则下完成第二场后开始显示图表。')} /></p></div> : null;
  const mid = Math.floor(list.length / 2), avg = (x: Session[]) => x.reduce((a, s) => a + s.accuracy, 0) / x.length, diff = Math.round((avg(list.slice(mid)) - avg(list.slice(0, mid))) * 100);
  const shown = at ?? list.length - 1;
  return (
    <figure class="trend">
      {pick}
      <figcaption><X t={L('Good choices in each session', '每场的好选择比例')} />{list.length >= 4 && <span class="soft"> <X t={{ en: diff === 0 ? 'No change between the first and second half.' : `${diff > 0 ? 'Up' : 'Down'} ${Math.abs(diff)} points between the first and second half.`, zh: diff === 0 ? '前后两半持平。' : `后半比前半${diff > 0 ? '提高' : '下降'} ${Math.abs(diff)} 个百分点。` }} /></span>}</figcaption>
      <div class="cols" onPointerLeave={() => setAt(null)}>{list.map((s, i) => (
        <button key={s.id} type="button" class={cx(i === shown && 'on')} aria-label={tx({ en: `Session ${i + 1}: ${Math.round(s.accuracy * 100)}% good, ${s.decisions} choices`, zh: `第 ${i + 1} 场：好选择 ${Math.round(s.accuracy * 100)}%，共 ${s.decisions} 次` })} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)}>
          <b>{i === shown ? `${Math.round(s.accuracy * 100)}%` : ''}</b><i style={{ height: `${s.accuracy * 100}%` }} />
        </button>
      ))}</div>
      <p class="soft"><X t={{ en: `Session ${sessions.indexOf(list[shown]) + 1}: ${list[shown].decisions} choices, ${list[shown].wins} ${list[shown].wins === 1 ? 'win' : 'wins'}.`, zh: `第 ${sessions.indexOf(list[shown]) + 1} 场：${list[shown].decisions} 次选择，和 ${list[shown].wins} 盘。` }} /></p>
    </figure>
  );
}
