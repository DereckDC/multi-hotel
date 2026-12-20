import React, { useState } from 'react';
import type { Reservation, Hotel } from '../types';
import { RoomiaBenefits } from './RoomiaBenefits';

const date = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const priority = (r: Reservation) =>
  r.estado === 'ocupada' ? 0 : ['finalizada','cancelada'].includes(r.estado) ? 2 : 1;

export function GuestBookings({ bookings, hotels, children }: {
  bookings: Reservation[];
  hotels: Hotel[];
  children: (booking: Reservation) => React.ReactNode;
}) {
  const [expanded, select] = useState<string | null>(null);
  const ordered = [...bookings].sort((a,b) =>
    priority(a) - priority(b) ||
    (priority(a) === 2 ? -1 : 1) * a.fechaEntrada.localeCompare(b.fechaEntrada));
  const groups = new Map<string, Reservation[]>();
  for (const item of ordered) {
    if (!groups.has(item.hotelId)) groups.set(item.hotelId, []);
    groups.get(item.hotelId)!.push(item);
  }
  const name = (r: Reservation) => hotels.find(h => h.id === r.hotelId)?.nombre || 'Alojamiento ' + r.hotelId;
  const current = ordered.find(r => r.id === expanded) || ordered[0];
  if (!current) return null;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 space-y-5">
        {[...groups].map(([id, items]) => (
          <section key={id} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
            <header className="flex items-center justify-between gap-3 bg-neutral-50 px-4 py-4">
              <h4 className="text-base font-semibold break-words min-w-0">{name(items[0])}</h4>
              <span className="text-xs text-neutral-500 shrink-0">{items.length} {items.length === 1 ? 'reserva' : 'reservas'}</span>
            </header>
            {items.map(r => {
              const open = expanded === r.id;
              return (
                <div key={r.id} className="border-t border-neutral-100">
                  <button type="button" aria-expanded={open} onClick={() => select(open ? null : r.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 p-4 text-left hover:bg-teal-50 aria-expanded:bg-teal-50">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{date(r.fechaEntrada)} – {date(r.fechaSalida)}</span>
                      <span className="text-xs text-neutral-500 break-all">{r.id} · {r.estado === 'pendiente' ? 'Pago pendiente' : r.estado}</span>
                    </span>
                    <span className="shrink-0 text-right text-sm font-semibold">
                      {r.reservationType === 'alquiler_mensual' && <span className="block text-xs">Pago inicial</span>}
                      ${r.total.toFixed(2)} <span aria-hidden="true">{open ? '−' : '+'}</span>
                    </span>
                  </button>
                  {open && children(r)}
                </div>
              );
            })}
          </section>
        ))}
      </div>
      <aside key={current.id} className="min-w-0 lg:sticky lg:top-6 lg:max-h-[80vh] lg:overflow-y-auto">
        <RoomiaBenefits reservation={current.id} />
        <p className="px-3 pt-2 text-xs text-neutral-500 break-words">{name(current)} · {current.id}</p>
      </aside>
    </div>
  );
}
