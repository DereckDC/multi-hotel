import React, { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import type { Review } from '../types';

type Entry = { alias: string; body: string; stars: number; source: string; updated: number };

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
      id: r.id, name: r.isAnonymous ? 'Anónimo' : r.userName || 'Huésped',
      date: r.fecha, rating: r.rating, text: r.comentario, label: 'Roomia PMS',
    })),
    ...entries.map(e => ({
      id: 'club:' + e.alias, name: '@' + e.alias,
      date: new Date(e.updated - 5 * 3600000).toISOString().slice(0,10),
      rating: e.stars, text: e.body, label: 'Roomia Club · ' + e.source,
    })),
  ].sort((a,b) => b.date.localeCompare(a.date));

  return <div className="space-y-3">
    <div className={'grid gap-4 ' + (cards.length > 1 ? 'md:grid-cols-2' : '')}>
      {cards.map(card => (
        <article key={card.id} className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-navy1 text-xs font-bold uppercase text-white">
                {card.name.replace(/^@/, '').slice(0,2)}
              </span>
              <strong className="break-all text-sm text-brand-navy1">{card.name}</strong>
            </div>
            <div className="flex gap-1" aria-label={card.rating + ' de 5 estrellas'}>
              {[1,2,3,4,5].map(n => <Star key={n} className={'h-4 w-4 ' + (n <= card.rating ? 'fill-current text-warning-500' : 'text-neutral-200')} />)}
            </div>
          </div>
          {card.text && <p className="my-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-700">{card.text}</p>}
          <footer className="mt-4 flex flex-wrap justify-between gap-2 border-t border-neutral-100 pt-3 text-xs">
            <span className="font-medium text-teal-700">{card.label}</span>
            <time className="text-neutral-500" dateTime={card.date}>{card.date.split('-').reverse().join('/')}</time>
          </footer>
        </article>
      ))}
    </div>
    {status === 'loading' && <p role="status" className="text-xs">Cargando opiniones…</p>}
    {status === 'error' && <button className="text-sm text-teal-700" onClick={() => setRetry(retry+1)}>Reintentar la carga de opiniones de Club</button>}
    {status === 'ready' && entries.length < count && <button className="rounded-xl border p-3 text-sm font-semibold text-teal-700" onClick={() => setOffset(entries.length)}>Mostrar más opiniones</button>}
  </div>;
}
