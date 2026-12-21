import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import type { Review } from '../types';

type Entry = { alias: string; body: string; stars: number; source: string; updated: number };

function maskedName(value?: string) {
  if (!value?.trim() || value.includes('@')) return 'Huésped';
  if (value.trim() === 'Anónimo') return 'Anónimo';
  const parts = value.trim().normalize('NFC').split(/\s+/);
  const surname = parts.length >= 4 ? parts[parts.length - 2] : parts[1];
  return [parts[0], surname].filter(Boolean).map(part =>
    part[0].toLocaleUpperCase('es') + '*'.repeat(Math.max(1, part.length - 1))
  ).join(' ');
}

function Comment({ text, name }: { text: string; name: string }) {
  const measure = React.useRef<HTMLParagraphElement>(null);
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const title = React.useId();
  React.useLayoutEffect(() => {
    const el = measure.current!;
    const content = el.firstElementChild!;
    const more = el.lastElementChild as HTMLElement;
    function fit() {
      if (!el.clientWidth) return;
      const limit = parseFloat(getComputedStyle(el).lineHeight) * 4 + 1;
      more.hidden = true;
      content.textContent = text;
      if (el.scrollHeight <= limit) {
        setPreview(null);
        return;
      }
      more.hidden = false;
      const chars = Array.from(text);
      let low = 0, high = chars.length;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        content.textContent = chars.slice(0, mid).join('').trimEnd();
        if (el.scrollHeight <= limit) low = mid;
        else high = mid - 1;
      }
      setPreview(chars.slice(0, low).join('').trimEnd());
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);
  const style = 'whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-6 text-neutral-700';
  return <div className="my-4 flex-1">
    <div className="relative">
      <p aria-hidden="true" ref={measure} className={style + ' invisible absolute inset-x-0 top-0 h-0 overflow-hidden'}>
        <span /><span className="whitespace-nowrap font-semibold">… Leer más</span>
      </p>
    </div>
    <p className={style + ' line-clamp-4'}>{preview ?? text}{preview !== null &&
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="cursor-pointer whitespace-nowrap font-semibold text-teal-700 after:absolute after:inset-0 after:rounded-2xl hover:underline">… Leer más</button>}
    </p>
    {preview !== null && <dialog ref={dialog} aria-labelledby={title}
      className="m-auto w-[92vw] max-w-lg rounded-2xl bg-white p-0 text-brand-navy1 shadow-xl backdrop:bg-black/50"
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="p-5">
        <div className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-3">
          <strong id={title} className="break-all">{name}</strong>
          <button type="button" className="shrink-0 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white" onClick={() => dialog.current?.close()}>Cerrar</button>
        </div>
        <p className={style + ' mt-4 max-h-[60dvh] overflow-y-auto overscroll-contain'}>{text}</p>
      </div>
    </dialog>}
  </div>;
}

export function HotelOpinions({ hotelId, reviews }: { hotelId: string; reviews: Review[] }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [offset, setOffset] = useState(0);
  const [count, setCount] = useState(0);
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState('loading');
  useEffect(() => {
    let active = true;
    async function load() {
      setStatus('loading');
      try {
        const url = new URL('https://club.roomiapms.site/directory');
        url.searchParams.set('hotelReviews', hotelId);
        url.searchParams.set('offset', String(offset));
        const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw Error();
        const page = await response.json();
        if (!Array.isArray(page.entries)) throw Error();
        if (!active) return;
        setEntries(old => offset ? [...old.slice(0, offset), ...page.entries] : page.entries);
        setCount(page.n);
        setStatus('ready');
      } catch { if (active) setStatus('error'); }
    }
    void load();
    return () => { active = false; };
  }, [hotelId, offset, retry]);

  const cards = [
    ...reviews.filter(r => r.source !== 'club').map(r => ({
      id: r.id, name: r.isAnonymous ? 'Anónimo' : maskedName(r.userName),
      date: r.fecha, rating: r.rating, text: r.comentario, label: 'Roomia PMS',
    })),
    ...entries.map(e => ({
      id: 'club:' + e.alias, name: '@' + e.alias,
      date: new Date(e.updated - 5 * 3600000).toISOString().slice(0,10),
      rating: e.stars, text: e.body, label: 'Roomia Club',
    })),
  ].sort((a,b) => b.date.localeCompare(a.date));

  const track = React.useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(3);
  const pages = Math.ceil(cards.length / size);
  useEffect(() => {
    const el = track.current!;
    const observer = new ResizeObserver(() => {
      const width = el.clientWidth;
      setSize(width >= 810 ? 3 : width >= 530 ? 2 : 1);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = track.current!;
    const current = Math.max(0, Math.min(page, pages - 1));
    el.scrollLeft = current * el.clientWidth;
    setPage(current);
  }, [size, pages]);
  function move(delta: number) {
    const el = track.current!;
    el.scrollTo({ left: (page + delta) * el.clientWidth,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  const control = 'flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white text-brand-navy1 hover:bg-teal-50 disabled:opacity-30';
  return <div className="min-w-0 space-y-3" role="region" aria-label="Reseñas" aria-roledescription="carrusel">
    <div ref={track} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      onScroll={e => {
        const el = e.currentTarget;
        if (el.clientWidth) setPage(Math.round(el.scrollLeft / el.clientWidth));
      }}>
      {Array.from({length: pages}, (_, i) => (
        <div key={i} className="grid w-full shrink-0 snap-start snap-always gap-3 py-1"
          style={{gridTemplateColumns: 'repeat(' + Math.min(size, cards.length) + ', minmax(0, 1fr))'}}>
          {cards.slice(i * size, (i + 1) * size).map(card => (
            <article key={card.id} className="relative flex min-w-0 flex-col rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
              <strong className="truncate text-sm font-semibold text-brand-navy1">{card.name}</strong>
              <div className="mt-2 flex gap-1" aria-label={card.rating + ' de 5 estrellas'}>
                {[1,2,3,4,5].map(n => <Star key={n} className={'h-4 w-4 ' + (n <= card.rating ? 'fill-current text-warning-500' : 'text-neutral-200')} />)}
              </div>
              <Comment name={card.name} text={card.text || ''} />
              <footer className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-3 text-xs">
                <span className="font-medium text-teal-700">{card.label}</span>
                <time className="text-neutral-500" dateTime={card.date}>{card.date.split('-').reverse().join('/')}</time>
              </footer>
                    </article>
          ))}
        </div>
      ))}
    </div>
    {pages > 0 && <div className="flex items-center justify-center gap-4">
      {pages > 1 && <button type="button" className={control} disabled={page === 0} aria-label="Reseñas anteriores" onClick={() => move(-1)}><ChevronLeft size={19}/></button>}
      <span aria-live="polite" className="text-sm font-medium text-neutral-600">{page + 1} de {pages}</span>
      {pages > 1 && <button type="button" className={control} disabled={page >= pages - 1} aria-label="Reseñas siguientes" onClick={() => move(1)}><ChevronRight size={19}/></button>}
    </div>}
    {status === 'loading' && <p role="status" className="text-xs">Cargando opiniones…</p>}
    {status === 'error' && <button className="text-sm text-teal-700" onClick={() => setRetry(retry+1)}>Reintentar la carga de opiniones de Club</button>}
    {status === 'ready' && entries.length < count && <button className="rounded-xl border p-3 text-sm font-semibold text-teal-700" onClick={() => setOffset(entries.length)}>Mostrar más opiniones</button>}
  </div>;
}
