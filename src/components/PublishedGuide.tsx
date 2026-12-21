import React, { useEffect, useState } from 'react';
import { Compass, ArrowUpRight } from 'lucide-react';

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

export function PublishedGuide({hotelId,compact=false}:{hotelId:string;compact?:boolean}) {
  const guide=usePublication(hotelId);
  if (!guide?.path) return null;
  return <a className={'flex items-center gap-3 rounded-2xl bg-brand-navy1 p-4 text-white hover:opacity-90 '+(compact?'mx-4 mb-4':'')}
    href={guide.path} target="_blank" rel="noopener noreferrer">
    <Compass className="shrink-0 text-brand-cyan" />
    <span className="flex-1"><strong className="block">Guía turística · {guide.city}</strong>
      <span className="text-sm">Tu alojamiento, lugares y beneficios de la zona</span></span>
    <ArrowUpRight className="shrink-0"/>
  </a>
}
