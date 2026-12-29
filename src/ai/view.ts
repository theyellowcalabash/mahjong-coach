/** What one player can legitimately see. The bots and the coach only ever receive this. */
import type { Counts, Meld, Tile } from '../engine/tiles.ts';
import { KINDS } from '../engine/tiles.ts';
import type { Game, Rules } from '../engine/game.ts';
import { seatWind, tilesLeft } from '../engine/game.ts';

export interface View {
  seat: number;
  hand: Counts;
  melds: Meld[];
  /** Copies of each tile that could still be in the wall or in another hand. */
  unseen: Counts;
  unseenTotal: number;
  left: number;
  rules: Rules;
  seatWind: number;
  roundWind: number;
  visible: Counts;
  opponents: { melds: Meld[]; discards: Tile[] }[];
}
export function viewOf(g: Game, seat: number): View {
  const p = g.players[seat];
  const unseen = new Array(KINDS).fill(0) as Counts;
  let total = 0;
  for (let t = 0; t < KINDS; t++) {
    let n = 4 - g.visible[t] - p.hand[t];
    if (p.melds.some((m) => m.concealed && m.tile === t)) n -= 4;
    unseen[t] = Math.max(0, n); total += unseen[t];
  }
  return {
    seat, hand: p.hand.slice(), melds: p.melds.map((m) => ({ ...m })), unseen, unseenTotal: total, left: tilesLeft(g), rules: g.cfg.rules,
    seatWind: seatWind(g, seat), roundWind: g.cfg.roundWind, visible: g.visible.slice(),
    opponents: [1, 2, 3].map((d) => { const q = g.players[(seat + d) % 4]; return { melds: q.melds.filter((m) => !m.concealed), discards: q.discards.map((x) => x.tile) }; }),
  };
}
