import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import type { Counts, Meld, Tile } from '../engine/tiles.ts';
import { toTiles } from '../engine/tiles.ts';
import type { Claim, Game } from '../engine/game.ts';
import { seatWind, tilesLeft, turnActions } from '../engine/game.ts';
import type { FanId } from '../engine/fan.ts';
import type { Analysis, Choice, Rated } from '../ai/coach.ts';
import { analyzeClaim, analyzeTurn } from '../ai/coach.ts';
import { hint, pct, signed, toGo, why, worth } from '../ai/explain.ts';
import type { Shape } from '../engine/arrange.ts';
import { arrange } from '../engine/arrange.ts';
import { resume, step, waitingFor } from '../ai/match.ts';
import type { T } from '../content/i18n.ts';
import { L, tk, windName } from '../content/i18n.ts';
import { levelOf } from '../content/course.ts';
import { MeldView, TileView, Tiles, X, cx, go, useLang, useText } from './bits.tsx';
import { dealHand, startLevel } from './play.tsx';
import { addSession, getSave, update, useSave } from './store.ts';

export const SEATS: T[] = [L('You', '你'), L('Right', '下家'), L('Across', '对家'), L('Left', '上家')];
const CALL: Record<string, T> = { chow: L('{^chow}', '{chow}'), pung: L('{^pung}', '{pung}'), kong: L('{^kong}', '{kong}'), win: L('{^hu}', '{hu}') };

export function Table() {
  const s = useSave(), m = s.match;
  if (!m) return <section class="band"><div class="in"><p class="empty"><X t={L('No game is under way.', '目前没有进行中的牌局。')} /></p><a class="btn main" href="#play"><X still t={L('Set up a game', '开一盘')} /></a></div></section>;
  // A new deal is a new table
  return <Hand key={m.hand.cfg.seed} />;
}

function Hand() {
  const s = useSave(), m = s.match!, lang = useLang(), tx = useText();
  const ref = useRef<Game | null>(null);
  if (!ref.current) ref.current = resume({ ...m.hand, moves: m.hand.moves });
  const g = ref.current;
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const [sel, setSel] = useState<number | null>(null), [coach, setCoach] = useState<'hint' | 'best' | null>(null);
  const w = waitingFor(g), over = g.phase === 'over', practice = m.kind === 'practice', scoring = g.cfg.rules.scoring;

  // Bots move one at a time so the table can be followed
  useEffect(() => {
    if (over || w) return;
    const id = setTimeout(() => { step(g, m.hand.level); redraw(0); }, g.phase === 'claim' ? 60 : s.fast ? 220 : 620);
    return () => clearTimeout(id);
  }, [g.steps, over, s.fast]);

  useEffect(() => { if (over && m.level && !getSave().played.includes(m.level)) update({ played: [...getSave().played, m.level] }); }, [over]);

  const me = g.players[0], drawn = w?.k === 'turn' ? me.drawn : null;
  const tiles = useMemo(() => { const c = me.hand.slice(); if (drawn !== null) c[drawn]--; const t = toTiles(c); return drawn !== null ? [...t, drawn] : t; }, [g.steps, g.phase]);
  const analysis = useMemo(() => (coach && w ? (w.k === 'turn' ? analyzeTurn(g) : analyzeClaim(g, 0, w.claims)) : null), [coach !== null, g.steps, g.phase]);

  function choose(c: Choice) {
    if (!waitingFor(g)) return;
    const cur = getSave().match!;
    step(g, m.hand.level, c);
    setSel(null); setCoach(null);
    update({ match: { ...cur, hand: { ...cur.hand, moves: [...cur.hand.moves, c] } } });
    redraw(0);
  }
  function tapTile(i: number) {
    if (w?.k !== 'turn') return;
    if (sel === i) choose({ t: 'discard', tile: tiles[i] }); else setSel(i);
  }
  const best = coach === 'best' && analysis ? analysis.best.choice : null;
  const bestTile = best?.t === 'discard' ? best.tile : null, firstBest = bestTile === null ? -1 : tiles.indexOf(bestTile);
  const acts = w?.k === 'turn' ? turnActions(g).filter((a) => a.t !== 'discard') : [];
  const last = g.log.at(-1), call = last && last.seat > 0 && last.e in CALL ? last : null;
  const rules = g.cfg.rules, level = m.level ? levelOf(m.level) : null;

  return (
    <section class={cx('game felt', over && 'over')} aria-label={tx(L('Mahjong table', '牌桌'))}>
      <div class="gamebar">
        <button type="button" class="btn ghost small" id="leave" onClick={() => go(practice ? 'practice' : 'play')}><X still t={L('Leave', '离开')} /></button>
        <span class="what">{practice ? <X t={{ en: `Hand ${m.done.length + 1} of ${m.total}`, zh: `第 ${m.done.length + 1} 盘，共 ${m.total} 盘` }} /> : level ? <X t={level.name} /> : <X t={rules.scoring ? L('Official scoring', '正式计分') : L('Free play', '自由对局')} />}{level?.rig && <small><X t={L('arranged deal', '起手经过安排')} /></small>}</span>
        <button type="button" class="btn ghost small" aria-pressed={s.fast} onClick={() => update({ fast: !s.fast })}><X still t={s.fast ? L('Fast', '快速') : L('Normal speed', '正常速度')} /></button>
      </div>

      <div class="board">
        {[3, 2, 1].map((p) => <Rival key={p} g={g} seat={p} call={call?.seat === p ? CALL[call.e] : null} chips={scoring ? m.chips[p] : null} />)}
        {[3, 2, 1, 0].map((p) => <Pond key={p} g={g} seat={p} />)}
        <div class="centre">
          <strong>{tilesLeft(g)}</strong><span><X still t={L('tiles left', '张余牌')} /></span>
          <span class="winds">{tx(L('Round', '圈风'))} {windName(g.cfg.roundWind, lang)}</span>
        </div>
        {over && <Result g={g} />}
      </div>

      {coach && analysis && <CoachPanel a={analysis} hand={me.hand} mode={coach} close={() => setCoach(null)} full={() => { setCoach('best'); helped(); }} play={choose} />}

      <div class="mine" hidden={over && g.result?.winner === 0}>
        <div class="melds">
          <span class={cx('who', w?.k === 'turn' && 'turn')}><X still t={SEATS[0]} /> · {windName(seatWind(g, 0), lang)}{scoring && <em>{signed(m.chips[0])}</em>}</span>
          {me.melds.map((x, i) => <MeldView key={i} m={x} mine />)}
          {me.flowers.length > 0 && <Tiles ts={me.flowers} cls="flowers" />}
        </div>
        <div class={cx('hand', w?.k === 'turn' && 'live')} role="group" aria-label={tx(L('Your hand', '你的手牌'))}>
          {tiles.map((t, i) => (
            <button key={i} type="button" class={cx('tapt', sel === i && 'on', i === firstBest && 'best', drawn !== null && i === tiles.length - 1 && 'drawn')} disabled={w?.k !== 'turn'} aria-pressed={sel === i} onClick={() => tapTile(i)}><TileView t={t} /></button>
          ))}
        </div>
      </div>

      <div class="actions" role="status">
        {over ? <After g={g} /> : w?.k === 'claim' ? (
          <>
            <p><X t={{ en: `${SEATS[g.offer!.seat].en} ${g.offer!.robbing ? 'adds' : 'throws'} ${tk(g.offer!.tile)}`, zh: `${SEATS[g.offer!.seat].zh}${g.offer!.robbing ? '加杠' : '打出'}${tk(g.offer!.tile)}` }} /></p>
            {w.claims.map((c, i) => <ClaimButton key={i} c={c} t={g.offer!.tile} best={!!best && same(best, c)} onClick={() => choose(c)} />)}
          </>
        ) : w ? (
          <>
            {acts.map((a, i) => <button key={i} type="button" class={cx('btn', a.t === 'win' ? 'red' : 'pale', best && same(best, a) && 'best')} onClick={() => choose(a)}><X still t={CALL[a.t]} />{a.t === 'kong' && <TileView t={a.tile} mini />}</button>)}
            {sel !== null ? <button type="button" class="btn main" id="discard" onClick={() => choose({ t: 'discard', tile: tiles[sel] })}><X still t={{ en: `Throw @${tiles[sel]}`, zh: `打出@${tiles[sel]}` }} /></button>
              : <p><X t={L('Your turn. Choose a tile to throw.', '轮到你了，选一张牌打出。')} /></p>}
          </>
        ) : <p class="soft"><X t={{ en: `${SEATS[g.turn].en} is playing`, zh: `${SEATS[g.turn].zh}行牌中` }} /></p>}
        {!practice && w && <span class="ask">
          <button type="button" class="btn ghost" id="hint" aria-pressed={coach === 'hint'} onClick={() => setCoach(coach === 'hint' ? null : 'hint')}><X still t={L('Hint', '提示')} /></button>
          <button type="button" class="btn ghost" id="best" aria-pressed={coach === 'best'} onClick={() => { if (coach === 'best') setCoach(null); else { setCoach('best'); helped(); } }}><X still t={L('Best move', '最佳打法')} /></button>
        </span>}
      </div>
    </section>
  );
  function helped() { const cur = getSave().match; if (cur && !cur.helped) update({ match: { ...cur, helped: true } }); }
}
const same = (a: Choice, b: Choice) => a.t === b.t && (a as { tile?: Tile }).tile === (b as { tile?: Tile }).tile;

function ClaimButton({ c, t, best, onClick }: { c: Claim; t: Tile; best: boolean; onClick: () => void }) {
  return (
    <button type="button" class={cx('btn', c.t === 'win' ? 'red' : c.t === 'pass' ? 'ghost' : 'pale', best && 'best')} onClick={onClick}>
      <X still t={c.t === 'pass' ? L('Pass', '过') : CALL[c.t]} />
      {c.t === 'chow' && <span class="tiles">{[0, 1, 2].map((i) => <TileView key={i} t={c.tile + i} cls={c.tile + i === t ? 'claimed' : ''} />)}</span>}
    </button>
  );
}

function Rival({ g, seat, call, chips }: { g: Game; seat: number; call: T | null; chips: number | null }) {
  const p = g.players[seat], n = p.hand.reduce((a, b) => a + b, 0), lang = useLang(), tx = useText();
  return (
    <div class={cx('rival', `r${seat}`, g.turn === seat && g.phase === 'act' && 'turn')}>
      <span class="who"><X still t={SEATS[seat]} /> · {windName(seatWind(g, seat), lang)}{chips !== null && <em>{signed(chips)}</em>}</span>
      <span class="backs" role="img" aria-label={tx({ en: `${n} tiles in hand`, zh: `手牌 ${n} 张` })}>{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>
      {(p.melds.length > 0 || p.flowers.length > 0) && <span class="melds">{p.melds.map((m, i) => <MeldView key={i} m={m} />)}{p.flowers.length > 0 && <span class="fl"><X still t={L('{^flower|s}', '{flower}')} /> {p.flowers.length}</span>}</span>}
      {call && <span class="call" key={g.steps}><X still t={call} /></span>}
    </div>
  );
}
function Pond({ g, seat }: { g: Game; seat: number }) {
  const d = g.players[seat].discards, tx = useText();
  const hot = g.offer?.seat === seat && !g.offer.robbing;
  return (
    <div class={cx('pond', `p${seat}`)} role="group" aria-label={tx({ en: `${SEATS[seat].en}: discards`, zh: `${SEATS[seat].zh}的弃牌` })}>
      {d.map((x, i) => <TileView key={i} t={x.tile} cls={cx(x.taken && 'taken', hot && i === d.length - 1 && 'hot')} />)}
    </div>
  );
}

const nameChoice = (o: Rated, offered?: Tile): T => {
  const c = o.choice;
  if (c.t === 'discard') return { en: tk(c.tile), zh: tk(c.tile) };
  if (c.t === 'pass') return L('Pass', '过');
  if (c.t === 'win') return CALL.win;
  if (c.t === 'chow') return { en: `{^chow} ${[0, 1, 2].map((i) => tk(c.tile + i)).join('')}`, zh: `{chow}${[0, 1, 2].map((i) => tk(c.tile + i)).join('')}` };
  const t = c.t === 'kong' && 'tile' in c ? c.tile : offered;
  return { en: `{^${c.t}}${t !== undefined ? ' ' + tk(t) : ''}`, zh: `{${c.t}}${t !== undefined ? tk(t) : ''}` };
};
export const doing = (o: Rated, offered?: Tile): T => (o.choice.t === 'discard' ? { en: `Throw @${o.choice.tile}`, zh: `打@${o.choice.tile}` } : nameChoice(o, offered));

export function Options({ a, chosen }: { a: Analysis; chosen?: Choice }) {
  const rows = a.options.slice(0, 5), mine = chosen && a.options.find((o) => same(o.choice, chosen));
  if (mine && !rows.includes(mine)) rows.push(mine);
  const risky = rows.some((o) => o.risk >= 0.005);
  return (
    <div class="scroll"><table class="opts">
      <thead><tr><th><X t={L('Choice', '选择')} /></th><th><X t={a.unit === 'win' ? L('Win chance', '和牌率') : L('Chips', '筹码')} /></th><th><X t={L('Distance', '还差')} /></th><th><X t={L('Helpful', '进张')} /></th>{risky && <th><X t={L('Risk', '点炮率')} /></th>}</tr></thead>
      <tbody>{rows.map((o, i) => (
        <tr key={i} class={cx(o === a.best && 'first', o === mine && 'yours')}>
          <td><X t={nameChoice(o)} /></td><td>{worth(o.value, a.unit)}</td><td><X t={o.needs > 1 ? { en: String(o.needs), zh: String(o.needs) } : toGo(o)} /></td><td>{o.usefulCount || '–'}</td>{risky && <td>{o.choice.t === 'discard' ? pct(o.risk) : '–'}</td>}
        </tr>
      ))}</tbody>
    </table></div>
  );
}
function CoachPanel({ a, hand, mode, close, full, play }: { a: Analysis; hand: Counts; mode: 'hint' | 'best'; close: () => void; full: () => void; play: (c: Choice) => void }) {
  return (
    <div class="coach" role="region" aria-live="polite">
      <div class="row"><h2>{mode === 'hint' ? <X t={L('Hint', '提示')} /> : <X t={doing(a.best)} />}</h2>{mode === 'best' && <button type="button" class="btn small main" onClick={() => play(a.best.choice)}><X still t={L('Play it', '照此打')} /></button>}<button type="button" class="quiet" onClick={close}><X still t={L('Close', '关闭')} /></button></div>
      {mode === 'hint' ? <><p><X t={hint(a, hand)} /></p><button type="button" class="btn small" onClick={full}><X still t={L('Show the best move', '显示最佳打法')} /></button></> : <>
        <p><X t={why(a, hand)} /></p>
        <Options a={a} />
        <p class="note"><X t={a.unit === 'win' ? L('Win chance is an estimate from the tiles you cannot see. Differences under 1 point rarely matter.', '和牌率是根据未见的牌估算的，相差不到 1 个百分点时差别不大。') : L('Expected chips for this hand, estimated from the tiles you cannot see. Differences under half a chip rarely matter.', '根据未见的牌估算这盘的预期筹码，相差不到半个筹码时差别不大。')} /></p>
      </>}
    </div>
  );
}

/* ---------- end of a hand ---------- */

const SPECIAL: Partial<Record<Shape, T>> = { pairs: L('{sevenPairs}', '{sevenPairs}'), orphans: L('{thirteenOrphans}', '{thirteenOrphans}'), unconnected: L('{shisanbukao}', '{shisanbukao}'), knitted: L('{knittedStraight}', '{knittedStraight}') };
/** The winning hand, laid out in the groups that make it a win. */
function WinHand({ g }: { g: Game }) {
  const r = g.result!, p = g.players[r.winner!], has = (id: FanId) => !!r.fan?.lines.some((l) => l.id === id);
  const { shape, groups } = arrange(p.hand, p.melds.length, has('sevenPairs')), special = has('nineGates') ? L('{nineGates}', '{nineGates}') : SPECIAL[shape];
  let marked = false;
  return <>
    {special && <p class="special"><X t={special} /></p>}
    <div class="winhand">{p.melds.map((m: Meld, i: number) => <MeldView key={i} m={m} mine />)}{groups.map((x, i) => <span class="tiles" key={`g${i}`}>{x.map((t, j) => { const hot = !marked && t === r.winTile; if (hot) marked = true; return <TileView key={j} t={t} cls={hot ? 'hot' : ''} />; })}</span>)}</div>
  </>;
}
function Result({ g }: { g: Game }) {
  const r = g.result!, rules = g.cfg.rules;
  const title: T = r.kind === 'draw' ? L('Nobody won', '无人和牌') : r.winner === 0 ? L('You won', '你和了') : { en: `${SEATS[r.winner!].en} won`, zh: `${SEATS[r.winner!].zh}和了` };
  const how: T = r.kind === 'draw' ? L('The wall ran out: a {huangpai}.', '牌墙已摸完，{huangpai}。') : r.selfDraw ? { en: `{^zimo} on ${tk(r.winTile!)}.`, zh: `{zimo}${tk(r.winTile!)}。` }
    : { en: `Won on ${tk(r.winTile!)} from ${r.loser === 0 ? 'you' : SEATS[r.loser!].en.toLowerCase()}.`, zh: `${r.loser === 0 ? '你' : SEATS[r.loser!].zh}打出${tk(r.winTile!)}点炮。` };
  return (
    <div class="result" role="status">
      <h2><X t={title} /></h2>
      <p><X t={how} /></p>
      {r.kind === 'win' && <WinHand g={g} />}
      {rules.scoring && r.fan && <>
        <ul class="fans">{r.fan.lines.map((l) => <li key={l.id}><span><X t={{ en: `{${l.id as FanId}}`, zh: `{${l.id}}` }} />{l.count > 1 && ` ×${l.count}`}</span><b>{l.value * l.count}</b></li>)}
          {!!r.flowers && <li><span><X t={L('{^flower|s}', '{flower}')} /></span><b>{r.flowers}</b></li>}
          <li class="sum"><span><X t={L('Total', '合计')} /></span><b>{r.fan.total + (r.flowers ?? 0)}</b></li></ul>
        <p class="chips">{[0, 1, 2, 3].map((x) => <span key={x}><X t={SEATS[x]} /> <b>{signed(r.chips[x])}</b></span>)}</p>
      </>}
    </div>
  );
}
function After({ g }: { g: Game }) {
  const m = useSave().match!, more = m.kind === 'practice' && m.done.length + 1 < m.total, level = m.level ? levelOf(m.level) : null;
  const chips = m.chips.map((c, i) => c + g.result!.chips[i]);
  const finish = () => {
    const id = Date.now(), done = [...m.done, m.hand];
    // The report fills in the numbers when it is first opened
    addSession({ id, kind: m.kind, hands: done, unit: g.cfg.rules.scoring ? 'chips' : 'win', accuracy: -1, avgLoss: 0, decisions: 0, wins: 0, coachWins: 0, chips: 0, coachChips: 0, helped: m.helped });
    update({ match: null });
    return id;
  };
  if (more) return <button type="button" class="btn main" id="next-hand" onClick={() => { const n = { ...m, done: [...m.done, m.hand], chips }; update({ match: { ...n, hand: dealHand(n, g.cfg.rules, m.hand.level) } }); }}><X still t={L('Next hand', '下一盘')} /></button>;
  return (
    <>
      <button type="button" class={cx('btn', m.kind === 'practice' ? 'main' : 'pale')} id="to-review" onClick={() => go(`review-${finish()}`)}><X still t={m.kind === 'practice' ? L('See your feedback', '查看反馈') : L('Review this hand', '复盘这一盘')} /></button>
      {m.kind === 'free' && <>
        <button type="button" class="btn main" id="again" onClick={() => { finish(); if (level) startLevel(level); else { const base = { kind: 'free' as const, total: 1, done: [], chips: [0, 0, 0, 0] }; update({ match: { ...base, hand: dealHand({ ...base, done: [] }, g.cfg.rules, getSave().bot) } }); } }}><X still t={L('Play another', '再来一盘')} /></button>
        <button type="button" class="btn ghost" id="done" onClick={() => { finish(); go(level ? 'learn' : 'play'); }}><X still t={L('Done', '完成')} /></button>
      </>}
    </>
  );
}
