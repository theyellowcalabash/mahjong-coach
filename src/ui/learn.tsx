import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Block, Level } from '../content/course.ts';
import { CORE_LEVELS, LESSONS, LEVELS, levelOf } from '../content/course.ts';
import type { Question } from '../content/questions.ts';
import { DRILL_SIZE, drawDrill, remember } from '../content/questions.ts';
import { L, tk } from '../content/i18n.ts';
import type { T } from '../content/i18n.ts';
import { newSeed } from '../engine/rng.ts';
import { Notation, TileView, Tiles, X, cx, useText } from './bits.tsx';
import { Figure } from './figures.tsx';
import { startLevel } from './play.tsx';
import { PASS, getSave, levelDone, levelParts, nextUp, passed, practiceOpen, update, useSave } from './store.ts';

const lessonOf = (id: string) => LESSONS.find((l) => l.id === id)!;
const SAMPLE: Record<string, string[]> = {
  basic: ['123m', '456p', '789s', 'EEE', 'CC'], pairs: ['22m', '55m', '11p', '88p', '33s', '66s', 'EE'], orphans: ['19m', '19p', '19s', 'ESWN', 'CFPP'],
  nine: ['111m', '2345678m', '999m', '5m'], unconnected: ['147m', '258p', '369s', 'ESN', 'CP'], betting: ['234m', '234p', '234s', '678p', '55s'],
};
const HERO: [string, T][] = [['234m', L('{run}', '{run}')], ['678p', L('{run}', '{run}')], ['456s', L('{run}', '{run}')], ['CCC', L('{triplet}', '{triplet}')], ['99p', L('{eyes}', '{eyes}')]];

export function Learn() {
  const s = useSave(), up = nextUp(s), started = Object.keys(s.drills).length > 0, open = practiceOpen(s);
  const core = CORE_LEVELS.filter((l) => levelDone(s, l)).length;
  return (
    <>
      <section class="hero felt band">
        <div class="in">
          <h1><X t={L('Make four sets and a pair', '凑成四副牌加一对将')} /></h1>
          <p><X t={L('That is how you win at mahjong. Learn it here from the first tile to the national standard rules, then play against bots with a coach beside you.', '这就是麻将和牌的基本目标。从认牌开始，一直学到国标规则，再在教练指点下和电脑对局。')} /></p>
          <div class="herohand">{HERO.map(([n, cap]) => <div key={n}><Notation s={n} /><span><X t={cap} /></span></div>)}</div>
          <div class="acts">
            {up?.lesson && <a class="btn main" href={`#lesson-${up.lesson}`}><X still t={started ? { en: `Continue: ${lessonOf(up.lesson).title.en}`, zh: `继续：${lessonOf(up.lesson).title.zh}` } : L('Start with the tiles', '从认牌开始')} /></a>}
            {up?.play && <button type="button" class="btn main" onClick={() => startLevel(up.level)}><X still t={{ en: `Play a practice hand: ${up.level.name.en}`, zh: `打一盘练习：${up.level.name.zh}` }} /></button>}
            {open ? <a class={cx('btn', up ? 'ghost' : 'main')} href="#practice"><X still t={L('Practice sessions', '实战练习')} /></a> : <a class="btn ghost" href="#play"><X still t={L('Play a game', '打一盘')} /></a>}
          </div>
        </div>
      </section>
      <section class="band path">
        <div class="in">
          <header class="row"><h2><X t={L('Your path', '学习路线')} /></h2><span class="soft">{`${core} / ${CORE_LEVELS.length} `}<X t={L('levels complete', '级已完成')} /></span></header>
          <p class="soft"><X t={L('Take the levels in order, or open anything you like.', '建议按顺序学习，也可以随意打开。')} /></p>
          {LEVELS.map((l) => <LevelCard key={l.id} l={l} next={up?.level.id === l.id ? up : null} />)}
        </div>
      </section>
    </>
  );
}

function LevelCard({ l, next }: { l: Level; next: ReturnType<typeof nextUp> }) {
  const s = useSave(), p = levelParts(s, l), done = p.done === p.of, played = s.played.includes(l.id);
  return (
    <article class={cx('level', done && 'done')} id={`level-${l.id}`}>
      <div class="about">
        <h3><X t={l.name} />{l.optional && <span class="tag"><X t={L('Optional', '选修')} /></span>}</h3>
        <p><X t={l.tag} /></p>
        <div class="sample">{SAMPLE[l.id].map((g) => <Notation key={g} s={g} />)}</div>
        <div class="meter" role="img" aria-label={`${p.done} / ${p.of}`}><i style={{ width: `${(p.done / p.of) * 100}%` }} /></div>
      </div>
      <ul>
        {l.lessons.map((x) => {
          const d = s.drills[x.id], ok = passed(s, x.id);
          return (
            <li key={x.id}><a href={`#lesson-${x.id}`} class={cx(ok && 'ok', next?.lesson === x.id && 'next')}>
              <Mark ok={ok} /><span><X still t={x.title} /></span>
              <small>{d ? <><X still t={L('Best', '最好')} />{` ${d.best}/${DRILL_SIZE}`}</> : next?.lesson === x.id ? <X still t={L('Next', '下一课')} /> : ''}</small>
            </a></li>
          );
        })}
        <li><button type="button" class={cx(played && 'ok', next?.play === l.id && 'next')} onClick={() => startLevel(l)}>
          <Mark ok={played} /><span><X still t={L('Practice hand', '练习对局')} /></span><small>{next?.play === l.id ? <X still t={L('Next', '下一步')} /> : ''}</small>
        </button></li>
      </ul>
    </article>
  );
}
const Mark = ({ ok }: { ok: boolean }) => <svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" />{ok && <path d="M7 12.5l3.4 3.4L17 9" />}</svg>;

const Blocks = ({ bs }: { bs: Block[] }) => <>{bs.map((b, i) => {
  if ('p' in b) return <p key={i}><X t={b.p} /></p>;
  if ('h' in b) return <h2 key={i}><X t={b.h} /></h2>;
  if ('list' in b) return <ul class="points" key={i}>{b.list.map((t, j) => <li key={j}><X t={t} /></li>)}</ul>;
  if ('rows' in b) return <div class="rows" key={i}>{b.rows.map((r, j) => <div key={j}><div class="groups">{r.g.map((g, k) => <Notation key={k} s={g} />)}</div><p><X t={r.cap} /></p></div>)}</div>;
  return <Figure key={i} f={b.figure} />;
})}</>;

export function LessonView({ id }: { id: string }) {
  const s = useSave(), x = lessonOf(id), l = levelOf(x.level), i = LESSONS.indexOf(x), next = LESSONS[i + 1], d = s.drills[id];
  return (
    <article class="lesson">
      <header class="felt band"><div class="in narrow">
        <a class="back" href="#learn"><X still t={l.name} /></a>
        <h1><X t={x.title} /></h1>
        <p><X t={x.intro} /></p>
      </div></header>
      <div class="band"><div class="in narrow prose">
        <Blocks bs={x.blocks} />
        <div class="endcard">
          <h2><X t={L('Check yourself', '自测')} /></h2>
          <p><X t={{ en: `${DRILL_SIZE} questions, drawn fresh each time. ${PASS} correct answers pass the lesson.`, zh: `共 ${DRILL_SIZE} 题，每次都不同，答对 ${PASS} 题即通过。` }} />{d && <> <X t={{ en: `Your best so far: ${d.best}.`, zh: `目前最好成绩：${d.best} 题。` }} /></>}</p>
          <div class="acts">
            <a class="btn main" href={`#drill-${id}`}><X still t={d ? L('Drill again', '再练一组') : L('Start the drill', '开始练习')} /></a>
            {next && <a class="btn" href={`#lesson-${next.id}`}><X still t={{ en: `Next: ${next.title.en}`, zh: `下一课：${next.title.zh}` }} /></a>}
          </div>
        </div>
      </div></div>
    </article>
  );
}

/* ---------- drills ---------- */

const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
/** For a tap-a-tile question any of the listed tiles is right; otherwise the full set is needed. */
const correct = (q: Question, picked: number[]) => (q.kind === 'hand' ? q.answer.includes(picked[0]) : same(q.answer, picked));

export function Drill({ id }: { id: string }) {
  const [seed, setSeed] = useState(newSeed), tx = useText(), top = useRef<HTMLHeadingElement>(null);
  const qs = useMemo(() => drawDrill(id, getSave().seen[id] ?? [], seed), [id, seed]);
  const [at, setAt] = useState(0), [picked, setPicked] = useState<number[]>([]), [shown, setShown] = useState(false), [log, setLog] = useState<number[][]>([]);
  const x = lessonOf(id), q = qs[at];
  const again = () => { setSeed(newSeed()); setAt(0); setPicked([]); setShown(false); setLog([]); scrollTo(0, 0); };
  useEffect(() => { if (at > 0) top.current?.focus({ preventScroll: true }); }, [at]);

  function check(p: number[]) {
    setPicked(p); setShown(true);
    const all = [...log, p]; setLog(all);
    const s = getSave();
    const patch: Partial<typeof s> = { seen: { ...s.seen, [id]: remember(s.seen[id] ?? [], [q]) } };
    if (all.length === qs.length) {
      const n = all.filter((a, i) => correct(qs[i], a)).length, d = s.drills[id];
      patch.drills = { ...s.drills, [id]: { best: Math.max(n, d?.best ?? 0), tries: (d?.tries ?? 0) + 1, last: n } };
    }
    update(patch);
  }
  if (at >= qs.length) return <DrillEnd id={id} qs={qs} log={log} again={again} />;
  const right = shown && correct(q, picked);
  const tap = (i: number) => { if (shown) return; if (q.kind === 'multi') setPicked(picked.includes(i) ? picked.filter((y) => y !== i) : [...picked, i]); else check([i]); };
  const state = (i: number) => (shown ? (q.answer.includes(i) ? 'yes' : picked.includes(i) ? 'no' : 'dim') : picked.includes(i) ? 'on' : '');
  const say = (i: number) => (shown ? (q.answer.includes(i) ? tx(L(', correct answer', '，正确答案')) : picked.includes(i) ? tx(L(', your answer', '，你的答案')) : '') : '');
  return (
    <section class="drill">
      <div class="felt band stage"><div class="in narrow">
        <div class="row"><a class="back" href={`#lesson-${id}`}><X still t={x.title} /></a>
          <ol class="dots" aria-label={`${at + 1} / ${qs.length}`}>{qs.map((_, i) => <li key={i} class={i < log.length ? (correct(qs[i], log[i]) ? 'yes' : 'no') : i === at ? 'now' : ''} />)}</ol></div>
        <h1 ref={top} tabIndex={-1}><X t={q.prompt} /></h1>
        {q.kind === 'hand' ? (
          <div class="taphand">{q.options.map((o, i) => <button key={i} type="button" class={cx('tapt', state(i))} disabled={shown} onClick={() => tap(i)}><TileView t={o.tiles![0]} /><span class="sr">{say(i)}</span></button>)}</div>
        ) : q.show?.map((g, i) => <div class="show" key={i}><Tiles ts={g.tiles} />{g.cap && <span><X t={g.cap} /></span>}</div>)}
      </div></div>
      <div class="band"><div class="in narrow">
        {q.kind !== 'hand' && <div class={cx('options', q.options.every((o) => o.tiles) && 'tileopts')}>
          {q.options.map((o, i) => <button key={i} type="button" class={cx('option', state(i))} aria-pressed={q.kind === 'multi' ? picked.includes(i) : undefined} disabled={shown} onClick={() => tap(i)}>{o.tiles && <Tiles ts={o.tiles} />}{o.text && <span><X still t={o.text} /></span>}<span class="sr">{say(i)}</span></button>)}
        </div>}
        {q.kind === 'multi' && !shown && <button type="button" class="btn main" disabled={!picked.length} onClick={() => check(picked)}><X still t={L('Check answer', '核对答案')} /></button>}
        <div role="status">
          {shown && <div class={cx('verdict', right ? 'yes' : 'no')}><h2><X t={right ? L('Correct', '答对了') : L('Not quite', '不对')} /></h2><p><X t={q.explain} /></p></div>}
        </div>
        {shown && <button type="button" class="btn main" onClick={() => { setAt(at + 1); setPicked([]); setShown(false); scrollTo(0, 0); }}><X still t={at + 1 < qs.length ? L('Next question', '下一题') : L('See result', '查看结果')} /></button>}
      </div></div>
    </section>
  );
}

function DrillEnd({ id, qs, log, again }: { id: string; qs: Question[]; log: number[][]; again: () => void }) {
  const s = useSave(), n = log.filter((a, i) => correct(qs[i], a)).length, ok = n >= PASS, x = lessonOf(id), l = levelOf(x.level);
  const up = l.lessons.find((y) => !passed(s, y.id)), wrong = qs.filter((q, i) => !correct(q, log[i]));
  return (
    <section class="drill">
      <div class="felt band stage"><div class="in narrow">
        <a class="back" href="#learn"><X still t={l.name} /></a>
        <h1>{`${n} / ${qs.length}`}</h1>
        <p><X t={ok ? { en: `You passed “${x.title.en}”.`, zh: `“${x.title.zh}”已通过。` } : { en: `${PASS} are needed to pass. The next set will have different questions.`, zh: `答对 ${PASS} 题才算通过。下一组题目会不同。` }} /></p>
        <div class="acts">
          {ok && up && <a class="btn main" href={`#lesson-${up.id}`}><X still t={{ en: `Next: ${up.title.en}`, zh: `下一课：${up.title.zh}` }} /></a>}
          {ok && !up && !levelDone(s, l) && <button type="button" class="btn main" onClick={() => startLevel(l)}><X still t={L('Play the practice hand', '开始练习对局')} /></button>}
          {ok && !up && levelDone(s, l) && <a class="btn main" href="#learn"><X still t={L('Back to your path', '返回学习路线')} /></a>}
          <button type="button" class={cx('btn', ok ? 'ghost' : 'main')} onClick={again}><X still t={L('Try a new set', '换一组题')} /></button>
          {!ok && <a class="btn ghost" href={`#lesson-${id}`}><X still t={L('Read the lesson again', '重读本课')} /></a>}
        </div>
      </div></div>
      {wrong.length > 0 && <div class="band"><div class="in narrow">
        <h2><X t={L('Worth another look', '再看一遍')} /></h2>
        <ul class="again">{wrong.map((q) => <li key={q.id}>
          <p><strong><X t={q.prompt} /></strong></p>
          {q.show?.map((g, i) => <Tiles key={i} ts={g.tiles} />)}
          <p><X t={L('Answer: ', '答案：')} />{q.kind === 'hand' ? <X t={{ en: [...new Set(q.answer.map((i) => q.options[i].tiles![0]))].map(tk).join(' / '), zh: [...new Set(q.answer.map((i) => q.options[i].tiles![0]))].map(tk).join('、') }} /> : q.answer.map((i) => <span class="ans" key={i}>{q.options[i].text ? <X t={q.options[i].text!} /> : <Tiles ts={q.options[i].tiles!} />}</span>)}</p>
          <p class="soft"><X t={q.explain} /></p>
        </li>)}</ul>
      </div></div>}
    </section>
  );
}
