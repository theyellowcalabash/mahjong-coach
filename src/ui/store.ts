/** Everything the app remembers. Kept in this browser, and also in the learner's private space when opened on claude.ai. */
import { useEffect, useReducer } from 'preact/hooks';
import type { BotLevel } from '../ai/bots.ts';
import type { SavedHand } from '../ai/match.ts';
import type { Mistake } from '../ai/review.ts';
import type { Lang } from '../content/i18n.ts';
import { CORE_LEVELS, LEVELS } from '../content/course.ts';
import type { Level } from '../content/course.ts';
import type { Skin } from './tileart.ts';
import { skinOf } from './tileart.ts';

export interface Attempt { best: number; tries: number; last: number; }
export interface Session {
  id: number;
  kind: 'practice' | 'free';
  hands: SavedHand[];
  unit: 'win' | 'chips';
  accuracy: number;
  avgLoss: number;
  decisions: number;
  wins: number;
  coachWins: number;
  chips: number;
  coachChips: number;
  top?: Mistake;
  /** The best move was shown during play. */
  helped?: boolean;
}
/** A game in progress: one hand of free play, or a practice session of several. */
export interface Match { kind: 'free' | 'practice'; level?: string; total: number; done: SavedHand[]; hand: SavedHand; helped?: boolean; chips: number[]; }
export interface Save {
  epoch: number;
  at: number;
  lang: Lang;
  numbers: boolean;
  skin: Skin;
  bot: BotLevel;
  fast: boolean;
  drills: Record<string, Attempt>;
  seen: Record<string, string[]>;
  played: string[];
  unlocked: boolean;
  sessions: Session[];
  match: Match | null;
}
const KEY = 'mahjong-coach';
const guess = (): Lang => (typeof navigator !== 'undefined' && /^zh/i.test(navigator.language) ? 'zh' : 'en');
const fresh = (epoch = 0): Save => ({ epoch, at: 0, lang: guess(), numbers: true, skin: 'classic', bot: 'gentle', fast: false, drills: {}, seen: {}, played: [], unlocked: false, sessions: [], match: null });
const valid = (x: unknown): Partial<Save> => (x && typeof x === 'object' && !Array.isArray(x) ? { ...x, skin: skinOf((x as Save).skin) } : {});
function load(): Save {
  let raw: unknown = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* storage blocked or damaged */ }
  return { ...fresh(), ...valid(raw) };
}

let save = load();
const subs = new Set<() => void>();
export const getSave = () => save;
export function useSave(): Save {
  const [, tick] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { subs.add(tick as () => void); return () => { subs.delete(tick as () => void); }; }, []);
  return save;
}
function put(next: Save) {
  save = next;
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* keep going in memory */ }
  for (const f of [...subs]) f();
}
export function update(patch: Partial<Save>) { put({ ...save, ...patch, at: Date.now() }); push(); }
export const reset = () => update({ ...fresh(save.epoch + 1), lang: save.lang, numbers: save.numbers, skin: save.skin });

/* ---------- progress ---------- */

export const PASS = 6;
export const passed = (s: Save, lesson: string) => (s.drills[lesson]?.best ?? 0) >= PASS;
export const levelParts = (s: Save, l: Level) => ({ done: l.lessons.filter((x) => passed(s, x.id)).length + (s.played.includes(l.id) ? 1 : 0), of: l.lessons.length + 1 });
export const levelDone = (s: Save, l: Level) => { const p = levelParts(s, l); return p.done === p.of; };
export const coreDone = (s: Save) => CORE_LEVELS.every((l) => levelDone(s, l));
export const practiceOpen = (s: Save) => s.unlocked || coreDone(s);
/** The next thing to do on the path. */
export function nextUp(s: Save): { lesson?: string; play?: string; level: Level } | null {
  for (const l of LEVELS) {
    const x = l.lessons.find((y) => !passed(s, y.id));
    if (x) return { lesson: x.id, level: l };
    if (!s.played.includes(l.id)) return { play: l.id, level: l };
  }
  return null;
}
const FULL_SESSIONS = 12, MAX_SESSIONS = 60, FREE_HANDS = 3;
/** Practice sessions are kept for the trend; only the latest free hands are. Older sessions keep their numbers but not the moves. */
function trim(list: Session[]): Session[] {
  const all = list.slice().sort((a, b) => a.id - b.id), practice = all.filter((x) => x.kind === 'practice').slice(-MAX_SESSIONS);
  const old = new Set(practice.slice(0, -FULL_SESSIONS).map((x) => x.id));
  return [...all.filter((x) => x.kind === 'free').slice(-FREE_HANDS), ...practice.map((x) => (old.has(x.id) && x.hands.length ? { ...x, hands: [] } : x))].sort((a, b) => a.id - b.id);
}
export const addSession = (x: Session) => update({ sessions: trim([...save.sessions.filter((y) => y.id !== x.id), x]) });

/* ---------- private copy on claude.ai ---------- */

export function merge(a: Save, b: Save): Save {
  if (a.epoch !== b.epoch) return a.epoch > b.epoch ? a : b;
  const [old, now] = a.at < b.at ? [a, b] : [b, a];
  const drills = { ...old.drills };
  for (const [k, v] of Object.entries(now.drills)) { const o = drills[k]; drills[k] = o ? { best: Math.max(o.best, v.best), tries: Math.max(o.tries, v.tries), last: v.last } : v; }
  const seen = { ...old.seen };
  for (const [k, v] of Object.entries(now.seen)) seen[k] = [...new Set([...(seen[k] ?? []), ...v])].slice(-200);
  const byId = new Map([...old.sessions, ...now.sessions].map((x) => [x.id, x]));
  return { ...now, drills, seen, played: [...new Set([...old.played, ...now.played])], unlocked: old.unlocked || now.unlocked, sessions: trim([...byId.values()]) };
}
interface Doc { exists: boolean; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean; hasPendingWrites?: boolean }; }
interface Ref { set(d: Record<string, unknown>): Promise<void>; onSnapshot(next: (s: Doc) => void, error: (e: unknown) => void): () => void; }
interface Host { use(name: string): Promise<any>; hot?: { data?: unknown; snapshot?(f: () => unknown): void; ready?(f: (d: unknown) => void): void }; }
export const host = (): Host | undefined => (globalThis as { claude?: Host }).claude;

let ref: Ref | null = null, ready = false, timer = 0, busy = false, stale = false;
export const synced = () => ready;
function push() {
  if (!ready) return;
  clearTimeout(timer);
  timer = setTimeout(send, 1500) as unknown as number;
}
async function send() {
  if (!ref) return;
  if (busy) { stale = true; return; }
  busy = true;
  try { await ref.set(JSON.parse(JSON.stringify(save))); } catch { ready = false; for (const f of [...subs]) f(); } finally { busy = false; }
  if (stale) { stale = false; push(); }
}
export async function connect() {
  const h = host();
  if (!h?.use) return;
  try {
    const [db, user] = await Promise.all([h.use('db'), h.use('user')]);
    const id: string | null = user ? await user.id() : null;
    if (!db || !id) return;
    ref = db.collection('data/users/' + id).doc('progress') as Ref;
    ref.onSnapshot((snap) => {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      const theirs = snap.exists ? { ...fresh(), ...valid(snap.data()) } : null;
      const first = !ready;
      ready = true;
      if (theirs && (theirs.at !== save.at || theirs.epoch !== save.epoch)) {
        const m = merge(save, theirs);
        // Never pull a table out from under a game being played here
        put(first && !save.match ? m : { ...m, match: save.match });
      } else if (first) for (const f of [...subs]) f();
    }, () => { ready = false; });
  } catch { /* stays local */ }
}
