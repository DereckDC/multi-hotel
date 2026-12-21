import { createClient } from "jsr:@supabase/supabase-js@2";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{headers,status});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return reply({},405);
 try{
 const token=req.headers.get("authorization")?.replace(/^Bearer /i,"");
 if(!token)return reply({},401);
 const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 const {data:{user},error}=await admin.auth.getUser(token);
 if(error||!user||user.is_anonymous)return reply({},401);
 const {code,company}=await req.json();
 if(typeof code!=="string"||!/^[0-9a-f-]{36}$/.test(code))return reply({error:"Código inválido"});
 const r=await fetch("https://club.roomiapms.site/api/bundle",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code}),redirect:"error",signal:AbortSignal.timeout(9000)});
 if(!r.ok)return reply({error:"Genera un código nuevo en Club y vuelve a intentarlo."});
 const {plan,ends,ref}=await r.json();
 if(!/^pack-(hotel|360)(-anual)?$/.test(plan)||!/^[0-9a-f]{32}$/.test(ref)||!Number.isSafeInteger(ends)||ends<=Date.now())return reply({error:"El paquete no incluye esta aplicación o ya venció."});
 const profile=await admin.from("users").select("hotelid,rol").eq("id",user.id).single();
 if(profile.error||profile.data.rol!=="hotel_admin")return reply({error:"Se requiere un administrador de hotel."});
 const owned=await admin.from("hotels").select("id").eq("owner_id",user.id);
 if(owned.error)throw Error();
 const ids=new Set(owned.data.map(x=>x.id));
 if(profile.data.hotelid)ids.add(profile.data.hotelid);
 if(ids.size!==1)return reply({error:"El paquete cubre una propiedad."});
 const rooms=await admin.from("rooms").select("id",{count:"exact",head:true}).in("hotelid",[...ids]);
 if(rooms.error||rooms.count===null||rooms.count>10)return reply({error:"El paquete cubre hasta 10 unidades."});
 const {data,error:applyError}=await admin.rpc("pms_paquete",{p_uid:user.id,p_ref:ref,p_fin:new Date(ends).toISOString(),p_anual:plan.endsWith("-anual")});
 if(applyError||data!==true)return reply({error:"Revisa que seas titular de Roomia 1 y que el paquete no esté usado en otra cuenta."});
 return reply({ok:true,ends});
 }catch{return reply({error:"No se pudo verificar el paquete. Inténtalo de nuevo."})}
});
