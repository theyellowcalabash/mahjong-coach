/** Starting games: free play, level practice hands and practice sessions. */
import { useState } from 'preact/hooks';
import type { Level } from '../content/course.ts';
import { CORE_LEVELS, LEVELS } from '../content/course.ts';
import { L } from '../content/i18n.ts';
import type { GameConfig, Rules } from '../engine/game.ts';
import { RULES_BASIC, RULES_FULL } from '../engine/game.ts';
import { ALL_SHAPES } from '../engine/needs.ts';
import { newSeed } from '../engine/rng.ts';
import type { BotLevel } from '../ai/bots.ts';
import { Seg, X, cx, go, useText } from './bits.tsx';
import type { Match, Session } from './store.ts';
import { getSave, levelDone, practiceOpen, update, useSave } from './store.ts';
import { Trend } from './report.tsx';
import { signed } from '../ai/explain.ts';
import { MISTAKES } from '../ai/review.ts';

/** The dealer moves on every hand, as in the national standard, so seat 0 deals the first. */
export function dealHand(m: Pick<Match, 'total' | 'done' | 'level'>, rules: Rules, bot: BotLevel): Match['hand'] {
  const n = m.done.length, l = LEVELS.find((x) => x.id === m.level);
  const cfg: GameConfig = { seed: newSeed(), rules, dealer: (4 - (n % 4)) % 4, roundWind: ((n / 4) | 0) % 4, ...(l?.rig ? { rig: l.rig } : {}) };
  return { cfg, level: bot, moves: [] };
}
export function start(o: { kind: Match['kind']; total: number; rules: Rules; level?: string }) {
  const s = getSave(), base = { kind: o.kind, total: o.total, done: [], level: o.level, chips: [0, 0, 0, 0] };
  update({ match: { ...base, hand: dealHand(base, o.rules, s.bot) } });
  go('table');
}
export const levelRules = (l: Level): Rules => (l.optional ? RULES_FULL : { ...RULES_BASIC, shapes: l.shapes });
export function startLevel(l: Level) { start({ kind: 'free', total: 1, rules: levelRules(l), level: l.id }); }

export function BotPicker({ id }: { id: string }) {
  const s = useSave(), tx = useText();
  return <Seg id={id} label={tx(L('Opponents', '对手水平'))} value={s.bot} onChange={(bot) => update({ bot })} options={[{ v: 'gentle', t: <X still t={L('Relaxed', '宽松')} /> }, { v: 'steady', t: <X still t={L('Solid', '稳健')} /> }]} />;
}
function Resume() {
  const s = useSave(), m = s.match;
  if (!m) return null;
  return (
    <div class="resume">
      <p><X t={m.kind === 'practice' ? { en: `You have a practice session under way: hand ${m.done.length + 1} of ${m.total}.`, zh: `有一场未完成的实战练习：第 ${m.done.length + 1} 盘，共 ${m.total} 盘。` } : L('You have a hand under way.', '有一盘未打完的牌。')} /></p>
      <a class="btn main" href="#table"><X still t={L('Resume', '继续')} /></a>
    </div>
  );
}

const upTo = (s: ReturnType<typeof getSave>) => { let n = 0; for (const l of CORE_LEVELS) if (levelDone(s, l)) n++; else break; return Math.min(n, CORE_LEVELS.length - 1); };
export function Play() {
  const s = useSave(), tx = useText();
  const [lv, setLv] = useState(() => (s.unlocked ? CORE_LEVELS.length - 1 : upTo(s))), [bet, setBet] = useState(false);
  const names = CORE_LEVELS.map((l, i) => ({ l, i }));
  return (
    <section class="setup felt band">
      <div class="in two">
        <div>
          <h1><X t={L('Play a hand', '打一盘')} /></h1>
          <p><X t={L('One hand against three bots. Ask for a hint, or see the best move, whenever you like.', '与三位电脑打一盘，随时可以要提示或查看最佳打法。')} /></p>
          <Resume />
        </div>
        <form class="panel" onSubmit={(e) => { e.preventDefault(); start({ kind: 'free', total: 1, rules: bet ? RULES_FULL : { ...RULES_BASIC, shapes: CORE_LEVELS[lv].shapes } }); }}>
          <fieldset disabled={bet}>
            <legend><X t={L('Winning hands in play', '可以和的牌型')} /></legend>
            {names.map(({ l, i }) => (
              <label key={l.id} class="check"><input id={`shape-${l.id}`} type="checkbox" checked={bet || i <= lv} disabled={i === 0 || bet} onChange={() => setLv(i <= lv ? i - 1 : i)} /><span><X still t={i === 0 ? L('Four sets and a pair', '四副牌加一对将') : l.name} /></span></label>
            ))}
            <small><X t={L('Each one is added on top of those above it.', '按顺序逐项增加。')} /></small>
          </fieldset>
          <label class="check"><input id="betting" type="checkbox" checked={bet} onChange={() => setBet(!bet)} /><span><X still t={L('Official scoring: 8 {fan} minimum, {flower|s} and play chips', '正式计分：8 {fan}起和，有{flower}，用筹码结算')} /></span></label>
          <div class="field"><span>{tx(L('Opponents', '对手水平'))}</span><BotPicker id="bot-play" /></div>
          <button class="btn main wide" type="submit"><X still t={s.match ? L('Start a new hand', '另开一盘') : L('Deal', '发牌')} /></button>
        </form>
      </div>
      <div class="in deals">
        <h2><X t={L('Practice deals', '专项练习')} /></h2>
        <p><X t={L('Your starting tiles are arranged so that the special hand is within reach, and some of your draws are helped. Bots play normally.', '你的起手牌经过安排，部分摸牌也会偏向你，让特殊牌型更容易做成。电脑正常打牌。')} /></p>
        <div class="acts">{CORE_LEVELS.filter((l) => l.rig).map((l) => <button key={l.id} type="button" class="btn ghost" onClick={() => startLevel(l)}><X still t={l.name} /></button>)}</div>
      </div>
    </section>
  );
}

export function Practice() {
  const s = useSave(), tx = useText(), open = practiceOpen(s), done = CORE_LEVELS.filter((l) => levelDone(s, l)).length;
  const [hands, setHands] = useState(4), [bet, setBet] = useState(false);
  const mine = s.sessions.filter((x) => x.kind === 'practice');
  return (
    <>
      <section class="setup felt band">
        <div class="in two">
          <div>
            <h1><X t={L('Practice sessions', '实战练习')} /></h1>
            <p><X t={L('Full hands with no hints. Afterwards every choice you made is compared with the coach’s, and the report shows what it cost you and what to work on.', '整盘对局，中途没有提示。结束后逐一对比你和教练的选择，告诉你损失了多少、该改进什么。')} /></p>
            <Resume />
          </div>
          {open ? (
            <form class="panel" onSubmit={(e) => { e.preventDefault(); start({ kind: 'practice', total: hands, rules: bet ? RULES_FULL : { ...RULES_BASIC, shapes: ALL_SHAPES } }); }}>
              <div class="field"><span>{tx(L('Hands', '盘数'))}</span><Seg id="hands" label={tx(L('Hands', '盘数'))} value={hands} onChange={setHands} options={[1, 4, 8, 16].map((v) => ({ v, t: String(v) }))} /></div>
              <div class="field"><span>{tx(L('Rules', '规则'))}</span><Seg id="rules" label={tx(L('Rules', '规则'))} value={bet ? 'official' : 'open'} onChange={(v) => setBet(v === 'official')} options={[{ v: 'open', t: <X still t={L('Any winning hand', '成牌即和')} /> }, { v: 'official', t: <X still t={L('Official, 8 {fan}', '国标 8 {fan}起和')} /> }]} /></div>
              {bet && !s.drills.minimum && <small><X t={L('The 8 {fan} minimum is taught in the optional scoring level.', '8 {fan}起和在选修的计番单元中讲解。')} /></small>}
              <div class="field"><span>{tx(L('Opponents', '对手水平'))}</span><BotPicker id="bot-practice" /></div>
              <button class="btn main wide" type="submit"><X still t={L('Start session', '开始练习')} /></button>
            </form>
          ) : (
            <div class="panel">
              <h2><X t={{ en: `Opens after the ${CORE_LEVELS.length} main levels`, zh: `完成 ${CORE_LEVELS.length} 个主要单元后开放` }} /></h2>
              <div class="meter"><i style={{ width: `${(done / CORE_LEVELS.length) * 100}%` }} /></div>
              <p>{`${done} / ${CORE_LEVELS.length}`}</p>
              <div class="acts"><a class="btn main" href="#learn"><X still t={L('Go to your path', '前往学习路线')} /></a>
                <button type="button" class="btn" id="unlock" onClick={() => update({ unlocked: true })}><X still t={L('I already know these rules', '我已经会这些规则')} /></button></div>
            </div>
          )}
        </div>
      </section>
      <section class="band"><div class="in">
        {mine.length === 0 ? <p class="empty"><X t={L('Your reports will be listed here after the first session.', '完成第一场练习后，报告会显示在这里。')} /></p> : <>
          <h2><X t={L('Your progress', '你的进步')} /></h2>
          <Trend sessions={mine} />
          <History list={mine} />
        </>}
      </div></section>
    </>
  );
}
export const dateOf = (id: number, zh: boolean) => new Date(id).toLocaleDateString(zh ? 'zh-CN' : 'en-GB', { day: 'numeric', month: 'short' });
function History({ list }: { list: Session[] }) {
  const lang = useSave().lang;
  return (
    <div class="scroll"><table class="hist">
      <thead><tr><th><X t={L('Session', '场次')} /></th><th><X t={L('Good choices', '好选择')} /></th><th><X t={L('Wins, you / coach', '和牌：你/教练')} /></th><th class="wide"><X t={L('Main leak', '主要失分')} /></th></tr></thead>
      <tbody>{list.slice().reverse().map((x) => (
        <tr key={x.id}>
          <td>{x.hands.length ? <a href={`#review-${x.id}`}>{dateOf(x.id, lang === 'zh')}</a> : dateOf(x.id, lang === 'zh')}</td>
          <td>{Math.round(x.accuracy * 100)}%</td><td>{x.wins} / {x.coachWins}{x.unit === 'chips' && <span class="soft"> ({signed(x.chips)})</span>}</td>
          <td class={cx('wide')}>{x.top ? <X t={MISTAKES[x.top].name} /> : '–'}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
