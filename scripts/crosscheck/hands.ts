/**
 * Random winning hands with this engine's score, one JSON per line, for comparison with PyMahjongGB.
 *   node scripts/crosscheck/hands.ts 20000 1 | python scripts/crosscheck/compare.py
 */
import { score } from '../../src/engine/fan.ts';
import { rng, randInt } from '../../src/engine/rng.ts';
import { KNITTED, ORPHAN_TILES } from '../../src/engine/needs.ts';
import type { Meld } from '../../src/engine/tiles.ts';
import { emptyCounts, meldTiles } from '../../src/engine/tiles.ts';
const N = +process.argv[2], r = rng(+process.argv[3]);
const out: string[] = [];
const biases = [()=>randInt(r,34), ()=>randInt(r,9), ()=>r()<.7?randInt(r,9):27+randInt(r,7), ()=>27+randInt(r,7), ()=>[0,8,9,17,18,26][randInt(r,6)], ()=>[0,8,9,17,18,26,27,28,29,30,31,32,33][randInt(r,13)], ()=>9*randInt(r,3)+randInt(r,4), ()=>9*randInt(r,3)+5+randInt(r,4), ()=>9*randInt(r,3)+3+randInt(r,3),()=>[19,20,21,23,25,32][randInt(r,6)],()=>9*randInt(r,3)+randInt(r,3),()=>9*randInt(r,3)+6+randInt(r,3),()=>[9,10,11,12,13,16,17,19,21,22,23,25,26,33][randInt(r,14)],()=>9*randInt(r,3)+[1,3,5,7][randInt(r,4)]];
while (out.length < N) {
  const c = emptyCounts(), hand = emptyCounts(); const melds: Meld[] = [];
  const mode = r();
  const b = biases[randInt(r, biases.length)];
  let ok = true;
  const use = (ts: number[], conceal: boolean) => { for (const t of ts) { if (++c[t] > 4) ok = false; if (conceal) hand[t]++; } };
  if (mode < .05) { ORPHAN_TILES.forEach(t=>use([t],true)); use([ORPHAN_TILES[randInt(r,13)]],true); }
  else if (mode < .1) { const p=[...KNITTED[randInt(r,6)],27,28,29,30,31,32,33]; p.splice(randInt(r,16),1); p.splice(randInt(r,15),1); use(p,true); }
  else if (mode < .2) { for (let i=0;i<7;i++){const t=b(); use([t,t],true);} }
  else if (mode < .22) { const o=9*randInt(r,3); [0,0,0,1,2,3,4,5,6,7,8,8,8].forEach(x=>use([o+x],true)); use([o+randInt(r,9)],true); }
  else {
    let sets = 4;
    if (mode < .27) { use(KNITTED[randInt(r,6)], true); sets = 1; }
    const pm = r(), om = r(), base = randInt(r,7), sameish = r()<.5;
    for (let i=0;i<sets;i++) {
      let t=b(); const pung = r()<pm;
      if (sameish) { t = 9*(r()<.6?i%3:randInt(r,3)) + Math.min(8, base + (r()<.4? i : r()<.4? 3*randInt(r,3) : 0)); }
      if (!pung && (t>=27||t%9>6)) { if (t>=27) {ok=false;break;} t = t-(t%9)+randInt(r,7); }
      if (r()<om) { const type = pung ? (r()<.35?'kong':'pung') : 'chow'; const m: Meld={type,tile:t}; if(type==='kong'&&r()<.5) m.concealed=true; melds.push(m); use(meldTiles(m),false); }
      else use(pung?[t,t,t]:[t,t+1,t+2],true);
    }
    const p=b(); use([p,p],true);
  }
  if (!ok) continue;
  const tiles:number[]=[]; hand.forEach((n,t)=>{for(let i=0;i<n;i++)tiles.push(t)});
  const win = tiles[randInt(r,tiles.length)];
  const self = r()<.5;
  const shown=melds.filter(m=>!m.concealed).flatMap(meldTiles).filter(t=>t===win).length; const lastOfKind = shown===3 || (c[win]===1 && r()<.1);
  const hasKong = melds.some(m=>m.type==='kong');
  const kong = r()<.05 && (self ? hasKong : c[win]===1), lastTile = r()<.05 && !(kong&&!self);
  const seatWind=randInt(r,4), roundWind=randInt(r,4);
  const s = score({ hand, melds, winTile: win, selfDraw: self, seatWind, roundWind, lastOfKind, kong, lastTile });
  out.push(JSON.stringify({ tiles, melds, win, self, lastOfKind, kong, lastTile, seatWind, roundWind, s }));
}
console.log(out.join('\n'));
