import React, { useState } from 'react';
import { hotelPoint } from '../mapPoint.mjs';
import { businessSections, guideDirectory, guideShops, nearestShops, normalize } from './guideShops.mjs';
import type { Hotel } from '../types';

type Props = {
  hotel: Hotel;
  name: string;
  city: string;
  directory: any[];
  labels: string[][];
  selection?: string[];
  change: (ids?: string[]) => void;
  loading: boolean;
  failed: boolean;
};

function distance(km: number | null) {
  if (km === null) return 'Sin distancia';
  return km < 1 ? Math.round(km * 1000) + ' m' : km.toLocaleString('es-EC', { maximumFractionDigits: 1 }) + ' km';
}

export function GuideShops({ name, hotel, city, directory: listings, labels, selection, change, loading, failed }: Props) {
  const directory = guideDirectory(listings,name,city);
  const [query, search] = useState('');
  const [expanded, expand] = useState<number[]>([]);
  const [onlySelected, filter] = useState(false);
  const manual = selection !== undefined;
  const cityOnly = !hotelPoint(hotel);
  const rows = nearestShops(directory, hotel).filter(row =>
    !cityOnly || normalize(row.city) === normalize(city) || selection?.includes(row.shop)
  );
  const selected = new Set<string>(selection ?? guideShops(directory, city, undefined).map(row => row.shop));
  const available = new Set(directory.filter(r => r.sponsored).map(r => r.shop));
  const missing = [...selected].filter(id => !available.has(id));
  const toggle = (id: string) => {
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    change([...rows.filter(row => selected.has(row.shop)).map(row => row.shop), ...missing]);
  };
  return <section className="rg-picks">
    <h2>Negocios recomendados</h2>
    <p>{cityOnly ? 'Falta el marcador del alojamiento. Por ahora verás los negocios de la ciudad y tus selecciones anteriores. Guarda la ubicación en la ficha para calcular distancias.' :
      'Distancias en línea recta desde ' + hotel.nombre + '. También se incluyen negocios de localidades vecinas.'}</p>
    <div className="rg-add">
      <button type="button" className="rg-pill" aria-pressed={!manual} onClick={() => { change(undefined); filter(false); }}>Automático por ciudad</button>
      <button type="button" className="rg-pill" aria-pressed={manual} disabled={loading || failed} onClick={() => change([...selected])}>Elegir negocios</button>
    </div>
    <p>{manual ? 'Solo aparecerán los negocios marcados mientras estén vigentes. Guarda la guía para aplicar los cambios.' :
      'Se incluyen todos los negocios aprobados y vigentes de ' + city + '. Al marcar o desmarcar uno, la lista pasará a selección manual.'}</p>
    {loading ? <p role="status">Consultando negocios…</p> : failed ?
      <p role="alert">No se pudo consultar Club. Se conservará tu selección y volveremos a intentarlo.</p> :
      <>
        <label>Buscar por negocio, categoría o localidad
          <input type="search" value={query} onChange={e => search(e.target.value)} placeholder="Ej. cafetería, Salinas"/>
        </label>
        <div className="rg-row">
          <button type="button" className="rg-pill" aria-pressed={onlySelected} onClick={() => filter(!onlySelected)}>
            {onlySelected ? 'Ver todos' : 'Ver seleccionados'} · {selected.size - missing.length}
          </button>
          {manual && <button type="button" className="rg-pill" onClick={() => { change([]); filter(false); }}>Desmarcar todos</button>}
        </div>
        {!!missing.length && <p>{missing.length} fuera del directorio. Quedan ocultos hasta que vuelvan a estar vigentes. <button type="button" className="rg-pill" onClick={() => change([...selected].filter(id => available.has(id)))}>Quitar de la guía</button></p>}
        {businessSections.map(cat => {
          const group = rows.filter(row => row.section === cat);
          const matches = group.filter(row => (!onlySelected || selected.has(row.shop)) &&
            normalize([row.name,row.city,row.address,row.category,labels[cat][0]].join(' ')).includes(normalize(query)));
          const open = expanded.includes(cat);
          const shown = open ? matches : matches.slice(0,3);
          return <section key={cat} className="rg-group">
            <div className="rg-row"><strong>{labels[cat][0]}</strong><span>{group.filter(row => selected.has(row.shop)).length} de {group.length}</span></div>
            {!matches.length && <p>{group.length ? 'Sin coincidencias.' : 'Sin negocios vigentes en esta categoría.'}</p>}
            {shown.map(row => <label key={row.shop} className="rg-choice">
              <input type="checkbox" checked={selected.has(row.shop)} onChange={() => toggle(row.shop)} />
              <span><strong>{row.name}</strong><span>{row.category} · {row.city}</span></span>
              <b>{distance(row.km)}</b>
            </label>)}
            {matches.length > 3 && <button type="button" className="rg-pill" aria-expanded={open}
              onClick={() => expand(open ? expanded.filter(id => id !== cat) : [...expanded,cat])}>
              {open ? 'Ver menos' : 'Ver todos (' + matches.length + ')'}
            </button>}
          </section>;
        })}
      </>}
    <a className="rg-pill" href="https://club.roomiapms.site/?panel" target="_blank" rel="noreferrer">Gestionar negocios en Roomia Club ↗</a>
  </section>;
}
