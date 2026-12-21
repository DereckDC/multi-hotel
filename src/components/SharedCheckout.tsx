import {useEffect,useState} from "react";
const hub="https://fyreapnukipdvcebvokj.supabase.co/functions/v1/checkout-test";
const home={club:"https://club.roomiapms.site/?panel",erp:"https://roomia-erp.vercel.app/configuracion/suscripcion"};
type Source=keyof typeof home;

export function returnToApp(key:string,id:string){
 const match=/^(club|erp)-([a-f0-9]{32})$/.exec(key);
 if(!match)return false;
 const url=new URL(home[match[1] as Source]);
 if(/^[1-9]\d{0,14}$/.test(id)){
   url.searchParams.set("clientTransactionId",match[2]);
   url.searchParams.set("id",id);
 }else url.searchParams.set("cancelado","1");
 window.location.replace(url.href);
 return true;
}

export default function SharedCheckout(){
 const params=new URLSearchParams(location.hash.slice(1));
 const source=params.get("source") as Source, ref=params.get("ref");
 const [data,set]=useState<{amount:number;plan:string;card?:string;app?:string}>();
 const [error,fail]=useState("");
 const ok=source==="club"||source==="erp";
 useEffect(()=>{
  if(!ok||!ref||!/^[a-f0-9]{32}$/.test(ref)){fail("Enlace de pago inválido.");return}
  let disposed=false;
  async function load(){
   try{
    for(let n=0;n<4;n++){
     const r=await fetch(hub,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"prepare",source,ref}),signal:AbortSignal.timeout(21000)});
     if(disposed)return;
     if(r.status===409&&n<3){await new Promise(done=>setTimeout(done,1100));continue;}
     const b=await r.json();
     if(!r.ok||!b.amount||!(b.card||b.app))throw Error();
     set(b);return;
    }
   }catch{if(!disposed)fail("No se pudo preparar el pago. Vuelve a tu suscripción para revisar la orden.")}
  }
  void load();
  return ()=>{disposed=true};
 },[source,ref,ok]);
 const action="block w-full rounded-xl bg-brand-navy1 text-white py-3 font-bold text-center mt-3";
 return <main className="min-h-screen bg-neutral-50 px-4 py-12">
  <section className="mx-auto max-w-md bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
   <img src="/RoomiaPMSLogoSinFondo.png" alt="Roomia" className="h-10 mb-6"/>
   <h1 className="text-xl font-bold">Suscripción de Roomia {source==="erp"?"ERP":"Club"}</h1>
   <p className="my-4 rounded-xl bg-warning-50 p-3 text-sm">Entorno de prueba. Usa la cuenta de probador registrada en PayPhone. La prueba no activa una suscripción comercial.</p>
   {error?<p role="alert">{error}</p>:!data?<p role="status">Verificando la orden…</p>:<>
    <p className="capitalize">{data.plan.replaceAll("-"," ")}</p>
    <p className="text-3xl font-semibold my-3">${(data.amount/100).toFixed(2)} USD</p>
    {data.card&&<a href={data.card} className={action}>Pagar con tarjeta</a>}
    {data.app&&<a href={data.app} className={action}>Pagar con la app PayPhone</a>}
    <p className="text-sm mt-4">Al terminar, vuelve a Roomia en esta pestaña para confirmar la operación.</p>
   </>}
   {ok&&<a className="block text-center mt-5 underline" href={home[source]}>Volver a mi suscripción</a>}
  </section>
 </main>
}
