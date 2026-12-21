import test from "node:test";
import assert from "node:assert/strict";
import {pmsMinutes,idleKey, monitorIdle} from "../src/sessionIdle.mjs";

function setup(minutes=10) {
  let now=1000000, expired=0;
  const reports=[], storage=new Map(), timers=new Map(), handlers=new Map();
  const host={
    Date:{now:()=>now},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    document:null,hidden:false,
    setTimeout(fn,ms){timers.set(fn,now+ms);return fn},
    clearTimeout(fn){timers.delete(fn)},
    addEventListener(event,fn){if(!handlers.has(event))handlers.set(event,new Set());handlers.get(event).add(fn)},
    removeEventListener(event,fn){handlers.get(event).delete(fn)}
  };
  host.document=host;
  const key=idleKey("app","one");
  const start=()=>monitorIdle({key,minutes,report:s=>reports.push(s),expire:()=>expired++},host as unknown as Window & typeof globalThis);
  const fire=(type,props={})=>handlers.get(type)?.forEach(fn=>fn({type,isTrusted:true,stopImmediatePropagation(){},...props}));
  return {host,start,key,storage,fire,reports,expired:()=>expired,advance(ms){now+=ms},
    run(){for(const [fn,at] of [...timers])if(at<=now){timers.delete(fn);fn()}},
    pending:()=>timers.size};
}
for(const minutes of [10,15,30])test(minutes+" min: aviso exacto, sin renovación pasiva y un solo cierre",()=>{
  const a=setup(minutes);a.start();a.advance(minutes*60000-60001);a.run();
  assert.deepEqual(a.reports,[]);
  a.advance(1);a.run();assert.deepEqual(a.reports,[60]);
  a.advance(59000);a.fire("pointerdown");a.fire("focus");a.run();
  assert.equal(a.reports.at(-1),1);
  a.advance(1000);a.run();a.fire("pageshow");
  assert.equal(a.expired(),1);assert.equal(a.pending(),0);
});
test("Recargar, mover el cursor y volver del segundo plano no amplían la sesión",()=>{
  const a=setup();const w=a.start();a.advance(300000);a.fire("mousemove");a.fire("keydown",{isTrusted:false});w.stop();
  a.start();a.advance(300001);a.fire("visibilitychange");assert.equal(a.expired(),1);
});
test("Actividad real y Continuar sesión renuevan el plazo. Un evento tardío no lo resucita",()=>{
  const a=setup();const w=a.start();a.advance(300000);a.fire("keydown");a.advance(540000);a.run();
  assert.equal(a.reports.at(-1),60);w.resume();assert.equal(a.reports.at(-1),null);
  a.advance(600001);a.fire("pointerdown");w.resume();assert.equal(a.expired(),1);
});
test("Una pestaña suspendida relee el plazo y respeta la actividad de otra",()=>{
  const a=setup();a.start();a.advance(540000);a.run();
  a.storage.set(a.key,"1540000");a.fire("storage",{key:a.key});assert.equal(a.reports.at(-1),null);
  a.advance(590000);a.storage.set(a.key,"2100000");a.run();assert.equal(a.expired(),0);
  a.advance(600000);a.fire("focus");assert.equal(a.expired(),1);
});
test("Usuarios y plataformas independientes. Al desmontar se eliminan los eventos",()=>{
  const a=setup();const w=a.start();w.stop();a.advance(610000);a.fire("focus");a.run();
  assert.equal(a.expired(),0);assert.equal(a.pending(),0);
  assert.notEqual(a.key,idleKey("app","two"));assert.notEqual(a.key,idleKey("other","one"));
  a.start();assert.equal(a.expired(),1);
});
test("Almacenamiento restringido conserva el contador en memoria",()=>{
  const a=setup();Object.defineProperty(a.host,"localStorage",{get(){throw Error()}});
  a.start();a.advance(600000);a.run();assert.equal(a.expired(),1);
});

test("PMS por rol",()=>{
 assert.deepEqual(["super_admin","hotel_admin","recepcionista","cliente"].map(pmsMinutes),[15,15,10,30]);
});
