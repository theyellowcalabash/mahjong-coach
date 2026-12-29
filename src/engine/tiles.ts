/**
 * Tile numbering used everywhere:
 *   0-8   万 characters 1-9     9-17  饼 dots 1-9     18-26 条 bamboo 1-9
 *   27-30 东 南 西 北           31-33 中 发 白        34-41 春夏秋冬梅兰竹菊
 */
export type Tile = number;
export type Counts = number[]; // length 34

export const KINDS = 34;
export const EAST = 27, SOUTH = 28, WEST = 29, NORTH = 30, RED = 31, GREEN = 32, WHITE = 33;

export const isFlower = (t: Tile) => t >= 34;
export const isHonor = (t: Tile) => t >= 27 && t < 34;
export const isWind = (t: Tile) => t >= 27 && t < 31;
export const isDragon = (t: Tile) => t >= 31 && t < 34;
export const suitOf = (t: Tile) => (t < 27 ? (t / 9) | 0 : 3);
/** 1-9 for suited tiles; 1-7 for honors. */
export const rankOf = (t: Tile) => (t < 27 ? (t % 9) + 1 : t - 26);
export const isTerminal = (t: Tile) => t < 27 && (t % 9 === 0 || t % 9 === 8);
export const isTerminalOrHonor = (t: Tile) => t >= 27 || isTerminal(t);

export const emptyCounts = (): Counts => new Array(KINDS).fill(0);
export function toCounts(tiles: readonly Tile[]): Counts {
  const c = emptyCounts();
  for (const t of tiles) if (t < KINDS) c[t]++;
  return c;
}
export function toTiles(c: Counts): Tile[] {
  const out: Tile[] = [];
  for (let t = 0; t < KINDS; t++) for (let i = 0; i < c[t]; i++) out.push(t);
  return out;
}

/** Compact notation such as "123m55p789sEESWNCFP" (C 中, F 发, P 白). */
export function parse(s: string): Tile[] {
  const out: Tile[] = [];
  let digits: number[] = [];
  const honors: Record<string, number> = { E: 27, S: 28, W: 29, N: 30, C: 31, F: 32, P: 33 };
  const base: Record<string, number> = { m: 0, p: 9, s: 18 };
  for (const ch of s.replace(/\s+/g, '')) {
    if (ch >= '1' && ch <= '9') digits.push(+ch);
    else if (ch in base) { for (const d of digits) out.push(base[ch] + d - 1); digits = []; }
    else if (ch in honors) out.push(honors[ch]);
    else throw new Error('bad tile notation: ' + s);
  }
  return out;
}

export type MeldType = 'chow' | 'pung' | 'kong';
export interface Meld {
  type: MeldType;
  /** Lowest tile for a chow; the tile itself otherwise. */
  tile: Tile;
  /** True only for a concealed kong. */
  concealed?: boolean;
  /** Which tile came from an opponent, and from whom (seat). */
  claimed?: Tile;
  from?: number;
}
export function meldTiles(m: Meld): Tile[] {
  if (m.type === 'chow') return [m.tile, m.tile + 1, m.tile + 2];
  return new Array(m.type === 'kong' ? 4 : 3).fill(m.tile);
}
