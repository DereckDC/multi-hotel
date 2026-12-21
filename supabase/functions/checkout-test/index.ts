import {createClient} from "jsr:@supabase/supabase-js@2";
const env=(key:string)=>Deno.env.get(key)?.trim()||"";
const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"));
const origin="https://www.roomiapms.site";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{headers,status});
const table=()=>db.from("roomia_checkout_test");
const token=env("PAYPHONE_TOKEN"),storeId=env("PAYPHONE_STORE_ID");
const ready=!!token&&!!storeId&&env("PAYPHONE_LIVE")!=="true"&&env("ROOMIA_SHARED_TEST")!=="off";
const endpoints={club:"https://club.roomiapms.site/api/test-order",erp:"https://lrpnrvyaqdfzmkhqegjv.supabase.co/functions/v1/test-order"};
const valid=(s:unknown)=>{
 if(typeof s!=="string"||!s)return null;
 const u=new URL(s);
 return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&/(^|\.)(payphonetodoesposible\.com|payphone\.app)$/.test(u.hostname)?u.href:null;
};
async function post(url:string,body:unknown,provider=false){
 const res=await fetch(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
  headers:{"Content-Type":"application/json",...(provider?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
 if(!res.ok)throw Error(provider?"PayPhone "+res.status:"Orden no disponible");
 return res.json();
}
const api="https://pay.payphonetodoesposible.com/api/button/";
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return reply({},405);
 try{
 const {action,source,ref,id}=await req.json();
 if(action==="status")return reply({ready,live:false});
 if(!ready)return reply({error:"Pruebas desactivadas"},503);
 if((source!=="club"&&source!=="erp")||typeof ref!=="string"||!/^[a-f0-9]{32}$/.test(ref))return reply({},400);
 const key=source+"-"+ref;
 const lookup=await table().select("*").eq("ref",key).maybeSingle();
 if(lookup.error)throw Error();
 let row=lookup.data;
 if(action==="prepare"){
   if(!row){
    const order=await post(endpoints[source as keyof typeof endpoints],{ref});
    if(order.ref!==ref||!Number.isSafeInteger(order.amount)||order.amount<=0||!Number.isSafeInteger(order.created)||order.created>Date.now()+10000||Date.now()-order.created>=600000||!/^[a-z0-9-]{1,60}$/.test(order.plan))return reply({},409);
    const insert=await table().insert({ref:key,amount:order.amount,plan:order.plan,created:new Date(order.created).toISOString()}).select("*").single();
    if(insert.error)return reply({error:"Reintenta desde el plan"},409);
    row=insert.data;
   }
   if(row.confirmed||Date.now()-Date.parse(row.created)>600000)return reply({error:"Orden cerrada o vencida"},409);
   if(!row.card_url&&!row.app_url){
    const lock=await table().update({busy_until:new Date(Date.now()+20000).toISOString()}).eq("ref",key).is("confirmed",null).is("card_url",null).is("app_url",null).or("busy_until.is.null,busy_until.lt."+new Date().toISOString()).select("ref").maybeSingle();
    if(!lock.data)return reply({error:"Preparación en curso. Espera unos segundos."},409);
    const base=Math.round(row.amount*100/115);
    const pp=await post(api+"Prepare",{amount:row.amount,amountWithTax:base,amountWithoutTax:0,tax:row.amount-base,currency:"USD",storeId,
      clientTransactionId:key,reference:"Prueba Roomia "+source+" "+row.plan,responseUrl:origin+"/pago/respuesta",cancellationUrl:origin+"/pago/respuesta?id=0&clientTransactionId="+key},true);
    const card_url=valid(pp.payWithCard),app_url=valid(pp.payWithPayPhone);
    if(!card_url&&!app_url)return reply({error:"PayPhone no generó enlaces de prueba"},502);
    const saved=await table().update({card_url,app_url,busy_until:null}).eq("ref",key).select("*").single();
    if(saved.error)throw Error();
    row=saved.data;
   }
   return reply({amount:row.amount,plan:row.plan,card:valid(row.card_url),app:valid(row.app_url)});
 }
 if(action!=="confirm"||!row||typeof id!=="string"||!/^[1-9]\d{0,14}$/.test(id))return reply({},400);
 if(!row.confirmed){
   if(Date.now()-Date.parse(row.created)>900000||(!row.card_url&&!row.app_url))return reply({},409);
   const lock=await table().update({busy_until:new Date(Date.now()+20000).toISOString()}).eq("ref",key).is("confirmed",null).or("busy_until.is.null,busy_until.lt."+new Date().toISOString()).select("ref").maybeSingle();
   if(!lock.data)return reply({error:"Confirmación en curso"},409);
   const proof=await post(api+"V2/Confirm",{id:Number(id),clientTxId:key},true);
   if(proof.statusCode!==3||proof.transactionStatus!=="Approved"||proof.currency!=="USD"||proof.amount!==row.amount||String(proof.transactionId)!==id||proof.clientTransactionId!==key)return reply({error:"Pago sin verificar"},409);
   const saved=await table().update({tx:id,confirmed:new Date().toISOString(),busy_until:null,card_url:null,app_url:null}).eq("ref",key).is("confirmed",null).select("*").single();
   if(saved.error)throw Error();
   row=saved.data;
 }
 if(row.tx!==id)return reply({},409);
 return reply({statusCode:3,transactionStatus:"Approved",currency:"USD",amount:row.amount,transactionId:id,clientTransactionId:ref,live:false});
 }catch(e){return reply({error:e instanceof Error&&/^PayPhone \d+$/.test(e.message)?e.message:"Orden no disponible o pendiente de verificación"},502)}
});
