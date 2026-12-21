import React, { useEffect, useState } from 'react';
import { Compass } from 'lucide-react';

export const guideEndpoint = import.meta.env.DEV && import.meta.env.VITE_LOCAL_GUIDES === 'true'
  ? '/local-guides' : 'https://club.roomiapms.site/api/guides';

export function usePublication(hotelId?: string) {
  const [result, set] = useState<{hotelId:string; path?:string; city?:string; error?:boolean}>();
  useEffect(() => {
    if (!hotelId) return;
    let active = true;
    let revision = 0;
    async function refresh() {
      const current = ++revision;
      try {
        const response = await fetch(guideEndpoint, {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({name:'guide_published',args:{h:hotelId}}),
          signal:AbortSignal.timeout(12000)
        });
        if (!response.ok) throw Error();
        const guide = await response.json();
        if (active && current === revision) set({
          hotelId: hotelId!,
          path: /^[a-f0-9-]{36}$/i.test(guide?.token) ? '/guia/' + guide.token : undefined,
          city:guide?.city
        });
      } catch { if (active && current === revision) set({hotelId:hotelId!,error:true}); }
    }
    void refresh();
    window.addEventListener('focus',refresh);
    const timer = window.setInterval(refresh,60000);
    return () => {active=false; window.removeEventListener('focus',refresh);clearInterval(timer)};
  },[hotelId]);
  return result?.hotelId === hotelId ? result : undefined;
}

const InlineGuide = React.lazy(()=>import('./Guide').then(m=>({default:m.InlineGuide})));

export function PublishedGuide({hotelId}:{hotelId:string}) {
  const guide=usePublication(hotelId);
  if (guide?.error) return <p role="status">No se pudo consultar la guía. Volveremos a intentarlo.</p>;
  if (!guide?.path) return null;
  return <section className="overflow-hidden rounded-2xl border border-neutral-200">
    <h4 className="flex items-center gap-2 bg-brand-navy1 p-4 text-white"><Compass size={19}/>Guía turística · {guide.city}</h4>
    <React.Suspense fallback={<p className="p-4">Cargando guía…</p>}>
      <InlineGuide key={guide.path} link={guide.path.slice(6)}/>
    </React.Suspense>
  </section>
}
