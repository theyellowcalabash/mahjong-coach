import { L } from '../content/i18n.ts';
import { DISCARD_RISK } from '../ai/risk.ts';
import { X, useText } from './bits.tsx';

/** Seats and turn order. Play runs anticlockwise: you, right, across, left. */
function TableFigure() {
  return (
    <figure class="fig seats felt">
      <div class="s-n"><strong><X t={L('Across', '对家')} /></strong></div>
      <div class="s-w"><strong><X t={L('Left', '上家')} /></strong><span><X t={L('Plays just before you. The only seat you may {chow} from.', '在你之前行牌，只能{chow}这一家的牌。')} /></span></div>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <path d="M60 98 A38 38 0 1 0 22 60" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" />
        <path d="M8 66 L22 44 L38 64 Z" fill="currentColor" transform="rotate(180 22 58)" />
      </svg>
      <div class="s-e"><strong><X t={L('Right', '下家')} /></strong><span><X t={L('Plays just after you.', '在你之后行牌。')} /></span></div>
      <div class="s-s"><strong><X t={L('You', '你')} /></strong></div>
      <figcaption><X t={L('Turns pass anticlockwise. A {pung}, {kong} or win may come from any seat.', '按逆时针方向轮流行牌。{pung}、{kong}、{hu}可以来自任何一家。')} /></figcaption>
    </figure>
  );
}

function PaymentFigure() {
  const cases = [
    { t: L('Won on a discard: you receive 36', '点和：你收 36'), pay: [[L('Discarder', '点炮者'), 12], [L('Second player', '另一家'), 0], [L('Third player', '第三家'), 0]] as const },
    { t: L('Self-draw: you receive 60', '自摸：你收 60'), pay: [[L('Each of three', '三家各付'), 12]] as const },
  ];
  return (
    <figure class="fig pay">
      <figcaption><X t={L('You win a 12 {fan} hand', '你和了一手 12 {fan}的牌')} /></figcaption>
      <p class="keys"><span class="k a" /><X t={L('Base 8', '底分 8')} /><span class="k b" /><X t={L('Value of the hand', '番数')} /></p>
      {cases.map((c) => (
        <div class="paycase" key={c.t.en}>
          <h4><X t={c.t} /></h4>
          {c.pay.map(([who, v]) => (
            <div class="bar2" key={who.en}><span><X t={who} /></span><span class="track"><i class="a" style={{ width: '40%' }}>8</i>{v > 0 && <i class="b" style={{ width: '60%' }}>{v}</i>}</span><b>{8 + v}</b></div>
          ))}
        </div>
      ))}
    </figure>
  );
}

function RiskFigure() {
  const tx = useText(), R = DISCARD_RISK.official, late = R.m[0].length - 2;
  const groups = [{ t: L('Middle numbers, 3 to 7', '中间张（三至七）'), k: 'm' }, { t: L('1s and 9s', '一和九'), k: 't' }, { t: L('{^honor|s}', '{honor}'), k: 'h' }] as const;
  const max = Math.max(...groups.map((g) => R[g.k][0][late]));
  return (
    <figure class="fig risk">
      <figcaption><X t={L('Chance that a discard is won on, by how many copies are already on the table', '打出一张被和的概率，按桌面已出现的张数')} /></figcaption>
      {groups.map((g) => (
        <div key={g.k}>
          <h4><X t={g.t} /></h4>
          {[0, 1, 2].map((n) => { const v = R[g.k][n][late]; return (
            <div class="bar1" key={n}><span>{tx({ en: `${n} seen`, zh: `已见 ${n} 张` })}</span><span class="track"><i style={{ width: `${(v / max) * 100}%` }} /></span><b>{(v * 100).toFixed(1)}%</b></div>
          ); })}
        </div>
      ))}
      <p class="note"><X t={L('With 15 to 28 tiles left. Measured over simulated hands between this app’s own bots.', '余牌 15 至 28 张时。数据来自本应用电脑玩家之间的模拟对局。')} /></p>
    </figure>
  );
}
export const Figure = ({ f }: { f: 'table' | 'payment' | 'risk' }) => (f === 'table' ? <TableFigure /> : f === 'payment' ? <PaymentFigure /> : <RiskFigure />);
