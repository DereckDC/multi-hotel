import { SelectPicker } from './ui';
import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, ExternalLink } from 'lucide-react';
import type { Hotel } from '../types';
import { slugify } from '../utils/hotelSlug';
import { usePublication } from './PublishedGuide';

const layouts = {
  reserva: { title:'Conoce y reserva', x:302, y:644, size:440 },
  guia: { title:'Guía turística', x:200, y:536, size:620 }
};

function Poster({kind, url, slug, message}:{
  kind:keyof typeof layouts; url?:string; slug:string; message:string;
}) {
  const [result,set] = useState<{url:string; png?:string}>();
  const layout = layouts[kind];
  const template = '/material/' + kind + '.png';
  useEffect(() => {
    if (!url) return;
    let active = true;
    async function draw(link:string) {
      const image = new Image();
      image.src = template;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 1536;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const qr = await QRCode.toCanvas(link, {errorCorrectionLevel:'Q',margin:4,scale:10,color:{dark:'#061c36'}});
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qr,layout.x,layout.y,layout.size,layout.size);
      if(active) set({url:link,png:canvas.toDataURL('image/png')});
    }
    draw(url).catch(()=>{if(active)set({url})});
    return ()=>{active=false};
  },[template,url,layout]);
  const png = result?.url === url ? result?.png : undefined;
  return <section className="flex min-w-0 flex-col items-center gap-4 rounded-2xl border border-neutral-200 bg-white p-4">
    <h3 className="text-lg font-semibold">{layout.title}</h3>
    <img src={png || template} alt={layout.title} className="w-full max-w-xs rounded-xl" />
    {url && png ? <>
      <a className="inline-flex items-center gap-2 rounded-xl bg-brand-navy1 px-5 py-3 text-sm font-semibold text-white"
         href={png} download={slug+'-'+kind+'.png'}><Download size={16}/> Descargar PNG con QR</a>
      <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm text-teal-700">Ver destino <ExternalLink size={15}/></a>
    </> : <p role="status" className="text-center text-sm">{!url ? message : result?.url===url ? 'No se pudo preparar el cartel.' : 'Preparando QR…'}</p>}
    <a className="text-sm underline" href={template} download={'plantilla-'+kind+'.png'}>Descargar plantilla sin QR</a>
  </section>
}

export function HotelMaterials({hotels}:{hotels:Hotel[]}) {
  const [id,select]=useState('');
  const hotel=hotels.find(h=>h.id===id) || hotels[0];
  const guide=usePublication(hotel?.id);
  if(!hotel) return <p>Registra un alojamiento para preparar sus carteles.</p>;
  const slug=slugify(hotel.nombre);
  const unique=slug && hotels.filter(h=>slugify(h.nombre)===slug).length===1;
  const base=import.meta.env.DEV ? location.origin : 'https://www.roomiapms.site';
  return <div className="space-y-4">
    <SelectPicker label="Alojamiento" showLabel className="w-full" value={hotel.id} onChange={e=>select(e.target.value)}>
        {hotels.map(h=><option key={h.id} value={h.id}>{h.nombre} · {h.ciudad}</option>)}
      </SelectPicker>
    {import.meta.env.DEV && <p className="rounded-xl bg-warning-50 p-3 text-sm">Vista local. Los QR apuntan a este servidor de prueba. Genera los definitivos en producción antes de imprimir.</p>}
    <div className="grid gap-5 md:grid-cols-2">
      <Poster kind="reserva" slug={slug} url={unique ? base+'/'+slug : undefined} message="Revisa el nombre del alojamiento para obtener una dirección única." />
      <Poster kind="guia" slug={slug} url={guide?.path ? base+guide.path : undefined} message={!guide?'Consultando publicación…':guide.error?'No se pudo verificar la publicación.':'Publica la guía del alojamiento para generar el QR.'} />
    </div>
  </div>
}
