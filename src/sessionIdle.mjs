export const warningMs = 60_000;
export function pmsMinutes(role) {
  return role === "cliente" ? 30 : role === "recepcionista" ? 10 : 15;
}
export function clubMinutes(home) {
  if (home.platform || home.manager || home.shops.some(s => s.owner || s.delegated)) return 15;
  return home.shops.some(s => s.cashier) ? 10 : 30;
}

export const idleKey = (app, id) => "roomia.idle." + app + "." + id;

// Each tab consults the shared timestamp before renewing or expiring a session.
// Only actual input advances it. A timer waking after suspension may be late.
export function monitorIdle({key, minutes, report, expire}, host = window) {
  const limit = minutes * 60_000;
  const now = () => host.Date.now();
  let last = 0, timer, stopped = false, seconds = null;
  function read() {
    try {
      const value = Number(host.localStorage.getItem(key));
      if (Number.isSafeInteger(value) && value > last && value <= now()) last = value;
    } catch { /* Restricted storage: keep the in-memory deadline. */ }
  }
  function write(time) {
    last = time;
    try { host.localStorage.setItem(key, String(time)); } catch {}
  }
  function update(intent) {
    if (stopped) return;
    read();
    const time = now();
    if (!last) write(time);
    let left = last + limit - time;
    host.clearTimeout(timer);
    if (left <= 0) {
      stopped = true;
      report(0);
      expire();
      return;
    }
    if (intent === "continue" || (intent === "activity" && left > warningMs)) {
      write(time);
      left = limit;
    }
    const next = left <= warningMs ? Math.ceil(left / 1000) : null;
    if (seconds !== next) report(seconds = next);
    timer = host.setTimeout(check, next === null ? left - warningMs : left - (next - 1) * 1000);
  }
  const check = () => update("check");
  const storage = event => { if (event.key === key) check(); };
  const input = event => {
    if (!event.isTrusted || event.repeat || host.document.hidden) return;
    update("activity");
    if (seconds !== null && event.type !== "keydown" &&
        !event.target?.closest?.("dialog[data-roomia-idle]")) event.stopImmediatePropagation();
  };
  const inputs = ["pointerdown","keydown","wheel","touchstart"];
  const wake = ["focus","pageshow"];
  for (const name of inputs) host.addEventListener(name,input,{capture:true,passive:true});
  for (const name of wake) host.addEventListener(name,check);
  host.addEventListener("storage",storage);
  host.document.addEventListener("visibilitychange",check);
  check();
  return {
    resume: () => update("continue"),
    stop() {
      stopped = true;
      host.clearTimeout(timer);
      for (const name of inputs) host.removeEventListener(name,input,true);
      for (const name of wake) host.removeEventListener(name,check);
      host.removeEventListener("storage",storage);
      host.document.removeEventListener("visibilitychange",check);
    }
  };
}
