import React, { useState } from 'react';
import type { Reservation, Hotel } from '../types';
import { RoomiaBenefits } from './RoomiaBenefits';
import { PublishedGuide } from './PublishedGuide';
import { bookingTab, paidStay } from './stay.mjs';
import { LockKeyhole, ChevronRight } from 'lucide-react';

const date = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const tabs = ['Próximas','En estadía','Historial'];

export function GuestBookings({ bookings, hotels, children }: {
  bookings: Reservation[];
  hotels: Hotel[];
  children: (booking: Reservation) => React.ReactNode;
}) {
  const [desktop, resize] = useState(()=>matchMedia('(min-width:1024px)').matches);
  React.useEffect(()=>{
    const media = matchMedia('(min-width:1024px)');
    const update = () => {resize(media.matches); if(media.matches) select(id=>id===null ? undefined : id)};
    media.addEventListener('change',update);
    return ()=>media.removeEventListener('change',update);
  },[]);
  const [tab, choose] = useState<string>();
  const [selected, select] = useState<string | null>();
  const active = tab ?? [tabs[1],tabs[0],tabs[2]].find(t=>bookings.some(r=>bookingTab(r)===t));
  const history = active === tabs[2];
  const ordered = bookings.filter(r=>bookingTab(r)===active).sort((a,b) =>
    (history ? -1 : 1) * a.fechaEntrada.localeCompare(b.fechaEntrada));
  const groups = new Map<string, Reservation[]>();
  for (const item of ordered) {
    if (!groups.has(item.hotelId)) groups.set(item.hotelId, []);
    groups.get(item.hotelId)!.push(item);
  }
  const current = ordered.find(r=>r.id===selected) ?? ordered[0];
  const mobileOpen = selected !== null;
  const details = current && <div key={current.id} className="min-w-0 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
    {children(current)}
    {'paymentMismatch' in current && !history ? <p role="status" className="bg-warning-50 p-4 text-sm text-warning-800">Los importes registrados no coinciden. Confirma el saldo con recepción antes de volver a pagar.</p> : paidStay(current) ? <div className="space-y-3 border-t border-neutral-100 p-3 sm:p-4">
      <RoomiaBenefits reservation={current.id} fixedHotel={current.hotelId} initiallyOpen/>
      <PublishedGuide hotelId={current.hotelId}/>
    </div> : !history && !['venta','alquiler_mensual'].includes(current.reservationType || '') &&
      <p className="flex gap-2 bg-neutral-50 p-4 text-xs text-neutral-600"><LockKeyhole size={16} className="shrink-0"/>La guía y los beneficios disponibles se habilitan al confirmar el pago completo.</p>}
  </div>;
  return <div className="space-y-4">
    <nav aria-label="Filtrar reservas" className="flex gap-1 rounded-2xl bg-neutral-100 p-1 sm:w-fit">
      {tabs.map(t=><button type="button" key={t} aria-pressed={active===t}
        className="flex-1 rounded-xl px-1 py-3 text-xs font-semibold whitespace-nowrap text-neutral-600 aria-pressed:bg-brand-navy1 aria-pressed:text-white sm:px-5 sm:text-sm"
        onClick={()=>{choose(t); select(undefined)}}>{t} · {bookings.filter(r=>bookingTab(r)===t).length}</button>)}
    </nav>
    {!current ? <p className="rounded-2xl bg-white p-6 text-sm">No hay reservas en esta sección.</p> :
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="min-w-0 space-y-4">
        {[...groups].map(([id, items]) => (
          <section key={id} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
            <header className="flex items-center justify-between gap-3 bg-neutral-50 p-4">
              <h4 className="min-w-0 break-words text-base font-semibold">{hotels.find(h=>h.id===id)?.nombre || 'Alojamiento'}</h4>
              <span className="text-xs text-neutral-500 shrink-0">{items.length} {items.length === 1 ? 'reserva' : 'reservas'}</span>
            </header>
            {items.map(r => {
              const open = current.id === r.id;
              return <div key={r.id} className="border-t border-neutral-100">
                <button type="button" aria-expanded={open && (desktop || mobileOpen)}
                  onClick={()=>select(open && mobileOpen && !desktop ? null : r.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 p-4 text-left hover:bg-info-50 aria-expanded:bg-info-50 aria-expanded:shadow-[inset_3px_0_0_#0891b2]">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{date(r.fechaEntrada)} – {date(r.fechaSalida)}</span>
                    <span className="text-xs text-neutral-500">{'paymentMismatch' in r ? 'Pago por verificar' : paidStay(r) ? 'Pago completo' : history ? (r.estado==='cancelada'?'Cancelada':'Finalizada') : r.montoPagado ? 'Abono registrado' : 'Por confirmar'}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm font-semibold">
                    {r.reservationType === 'alquiler_mensual' && <span className="block text-xs">Pago inicial</span>}
                    ${r.total.toFixed(2)}
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-info-700"/>
                </button>
                {open && mobileOpen && !desktop && details}
              </div>;
            })}
          </section>
        ))}
      </div>
      {desktop && details}
    </div>}
  </div>;
}
