import type { ComponentChildren, JSX } from 'preact';
import { createContext } from 'preact';
import { useContext, useEffect, useRef } from 'preact/hooks';
import type { Meld, Tile } from '../engine/tiles.ts';
import { meldTiles, parse } from '../engine/tiles.ts';
import type { Lang, T } from '../content/i18n.ts';
import { pieces, plain, termOf, tileName } from '../content/i18n.ts';
import { getSave } from './store.ts';
import type { Skin } from './tileart.ts';
import { useSkin } from './tileart.ts';

export const LangCtx = createContext<Lang>('en');
export const useLang = () => useContext(LangCtx);
export const TermCtx = createContext<(key: string) => void>(() => {});
export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

/** Lesson and interface text. Terms open their three names unless `still` is set, as inside buttons. */
export function X({ t, still }: { t: T; still?: boolean }) {
  const lang = useLang(), open = useContext(TermCtx);
  return <>{pieces(t, lang).map((p) => {
    const body = p.k === 'tile' ? <TileView t={p.tile} mini /> : p.k === 'term' && !still
      ? <button type="button" class="term" onClick={() => open(p.key)}>{p.s}</button> : p.s;
    return p.bold ? <strong>{body}</strong> : body;
  })}</>;
}
export const useText = () => { const lang = useLang(); return (t: T) => plain(t, lang); };

const CORNER = 'ESWNCFP';
export function TileView({ t, mini, cls, style, label, skin }: { t: Tile; mini?: boolean; cls?: string; style?: JSX.CSSProperties; label?: boolean; skin?: Skin }) {
  const lang = useLang(), corner = getSave().numbers && t < 34 ? (t < 27 ? (t % 9) + 1 : CORNER[t - 27]) : null;
  return (
    <span class={cx('tile', mini && 'mini', cls)} style={style} role="img" aria-label={label === false ? undefined : tileName(t, lang)} aria-hidden={label === false ? 'true' : undefined}>
      <svg aria-hidden="true"><use href={`#${useSkin(skin ?? getSave().skin)}-${t}`} /></svg>
      {corner !== null && !mini && <b aria-hidden="true">{corner}</b>}
    </span>
  );
}
export const Tiles = ({ ts, cls }: { ts: readonly Tile[]; cls?: string }) => <span class={cx('tiles', cls)}>{ts.map((t, i) => <TileView key={i} t={t} />)}</span>;
export const Notation = ({ s, cls }: { s: string; cls?: string }) => <Tiles ts={parse(s)} cls={cls} />;
/** A claimed tile is laid on its side, as at a real table. */
export function MeldView({ m, mine }: { m: Meld; mine?: boolean }) {
  const ts = meldTiles(m);
  let marked = false;
  return (
    <span class="tiles meld">
      {ts.map((t, i) => {
        if (m.concealed && (mine ? i === 0 || i === 3 : true)) return <span key={i} class="tile back" />;
        const side = !marked && m.claimed === t; if (side) marked = true;
        return <TileView key={i} t={t} cls={side ? 'claimed' : ''} />;
      })}
    </span>
  );
}

export function Seg<V extends string | number>({ id, label, value, options, onChange }: { id: string; label: string; value: V; options: { v: V; t: ComponentChildren; lang?: string }[]; onChange: (v: V) => void }) {
  return (
    <div class="seg" role="radiogroup" aria-label={label} id={id}>
      {options.map((o) => <button key={o.v} id={`${id}-${o.v}`} type="button" role="radio" aria-checked={o.v === value} lang={o.lang} onClick={() => onChange(o.v)}>{o.t}</button>)}
    </div>
  );
}

/** One term in all three forms, whichever is on display. */
export function TermCard({ k, close }: { k: string; close: () => void }) {
  const t = termOf(k), lang = useLang(), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node) && !(e.target as Element).closest?.('.term')) close(); };
    addEventListener('keydown', key); addEventListener('pointerdown', out);
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', out); was?.isConnected && was.focus({ preventScroll: true }); };
  }, []);
  return (
    <div class="termcard" role="dialog" aria-label={t[lang]} tabIndex={-1} ref={ref}>
      <div><span class="han" lang="zh-Hans">{t.zh}</span><span class="py">{t.py}</span><span class="eng">{t.en}</span></div>
      {t.note && <p>{plain(t.note, lang)}</p>}
      <button type="button" class="quiet" onClick={close}><X t={{ en: 'Close', zh: '关闭' }} /></button>
    </div>
  );
}

export const go = (hash: string) => { location.hash = hash; };
