import React, { useState } from 'react';
import type { Reservation, Hotel } from '../types';
import { RoomiaBenefits } from './RoomiaBenefits';
import { useBackHandler } from "../utils/backButton";
import { PublishedGuide, usePublication } from './PublishedGuide';
import { bookingTab, paidStay } from './stay.mjs';
import { LockKeyhole, ChevronRight, ArrowLeft, Gift, Compass } from 'lucide-react';

const date = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const tabs = ['Próximas','En estadía','Historial'];

export function GuestBookings({ bookings, hotels, intro, children }: {
  intro: React.ReactNode;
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
  const guide = usePublication(current && paidStay(current) && (desktop || mobileOpen) ? current.hotelId : undefined);
  const [panel, setPanel] = useState<{id:string; type:'guide'|'club'} | null>(null);
  const trigger = React.useRef<HTMLButtonElement | null>(null);
  const back = React.useRef<HTMLButtonElement>(null);
  const inGuide = panel?.type === 'guide';
  const expanded = !!current && current.id === panel?.id && paidStay(current) && (!inGuide || !!guide?.path);
  const open = (type:'guide'|'club', button:HTMLButtonElement) => {
    trigger.current = button;
    setPanel({id:current.id,type});
  };
  useBackHandler(expanded, () => setPanel(null));
  React.useEffect(() => {
    if (!expanded) {
      if (panel) setPanel(null);
      trigger.current?.focus();
      trigger.current = null;
      return;
    }
    back.current?.focus({preventScroll:true});
    back.current?.closest('section')?.scrollIntoView({block:'start'});
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPanel(null);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [expanded, panel]);
  const details = current && <div key={current.id} className="min-w-0 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
    {children(current)}
    {'paymentMismatch' in current && !history ? <p role="status" className="bg-warning-50 p-4 text-sm text-warning-800">Los importes registrados no coinciden. Confirma el saldo con recepción antes de volver a pagar.</p> : paidStay(current) ? <div className="space-y-3 border-t border-neutral-100 p-3 sm:p-4">
      {guide?.path && <button type="button" onClick={e=>open('guide', e.currentTarget)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-brand-navy1 bg-brand-navy1 p-4 text-left font-semibold text-white hover:opacity-90">
        <Compass size={20} aria-hidden/> Mi guía turística
        <ChevronRight size={18} className="ml-auto shrink-0" aria-hidden/>
      </button>}
      {guide?.error && <p role="status">No se pudo consultar la guía. Volveremos a intentarlo.</p>}
      <button type="button" onClick={e=>open('club', e.currentTarget)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-info-100 bg-info-50 p-4 text-left font-semibold text-brand-navy1 hover:bg-info-100">
        <Gift size={20} aria-hidden/> Roomia Club · Mis beneficios
        <ChevronRight size={18} className="ml-auto shrink-0" aria-hidden/>
      </button>

    </div> : !history && !['venta','alquiler_mensual'].includes(current.reservationType || '') &&
      <p className="flex gap-2 bg-neutral-50 p-4 text-xs text-neutral-600"><LockKeyhole size={16} className="shrink-0"/>La guía y los beneficios disponibles se habilitan al confirmar el pago completo.</p>}
  </div>;
  return <>
    {expanded && <section key={current.id} aria-label={inGuide ? "Mi guía turística" : "Roomia Club"} className="scroll-mt-24 min-h-[calc(100dvh-10rem)] w-full min-w-0 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 bg-brand-navy1 p-5 text-white">
        <div>
          <h4 className="text-lg font-semibold">{inGuide ? 'Mi guía turística' : 'Roomia Club · Mis beneficios'}</h4>
          <p className="text-sm">{hotels.find(h=>h.id===current.hotelId)?.nombre} · {date(current.fechaEntrada)} – {date(current.fechaSalida)}</p>
        </div>
        <button ref={back} type="button" onClick={()=>setPanel(null)}
          className="flex scroll-mt-28 cursor-pointer items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-brand-navy1">
          <ArrowLeft size={16} aria-hidden/> Volver a mi reserva
        </button>
      </header>
      {inGuide && guide?.path ? <PublishedGuide path={guide.path}/> : <RoomiaBenefits reservation={current.id} fixedHotel={current.hotelId}/>}
    </section>}
    <div hidden={expanded} className="space-y-4">
    {intro}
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
  </div></>;
}
