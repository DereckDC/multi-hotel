import React, {useLayoutEffect, useRef, useState} from "react";
import {idleKey, monitorIdle} from "./sessionIdle.mjs";
import "./sessionIdle.css";

type Props = {
  app: "PMS" | "Club";
  identity: string;
  minutes: number;
  logout: () => Promise<void>;
};

export function SessionTimeout({app, identity, minutes, logout}: Props) {
  const [seconds, setSeconds] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const monitor = useRef<ReturnType<typeof monitorIdle> | null>(null);
  const finish = useRef(logout);
  const closing = useRef(false);
  finish.current = logout;
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    monitor.current?.stop();
    setSeconds(0);
    setFailed(false);
    void finish.current().catch(() => {
      closing.current = false;
      setFailed(true);
    });
  };
  useLayoutEffect(() => {
    if (closing.current) return;
    setSeconds(null);
    const watcher = monitorIdle({key:idleKey(app,identity),minutes,report:setSeconds,expire:close});
    monitor.current = watcher;
    return () => watcher.stop();
  }, [app,identity,minutes]);
  const visible = seconds !== null;
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!visible || !el) return;
    el.showModal();
    return () => el.close();
  }, [visible]);
  if (seconds === null) return null;
  return <dialog ref={dialog} data-roomia-idle="" aria-labelledby="idle-title" aria-describedby="idle-message"
    onCancel={event=>event.preventDefault()} onKeyDown={e=>e.stopPropagation()}>
    <div className="idle-content">
      <strong>Roomia {app}</strong>
      <h2 id="idle-title">{seconds ? "¿Sigues aquí?" : "Sesión bloqueada"}</h2>
      <p id="idle-message">{seconds ? "Por tu seguridad, cerraremos la sesión por inactividad en" :
        failed ? "No se pudo completar el cierre. Revisa tu conexión y vuelve a intentarlo." : "Cerrando tu sesión…"}</p>
      {seconds > 0 && <>
        <div role="timer">{seconds === 60 ? "01:00" : "00:" + String(seconds).padStart(2,"0")}</div>
        <button type="button" onClick={()=>monitor.current?.resume()}>Continuar sesión</button>
        <button type="button" className="idle-exit" onClick={close}>Cerrar sesión</button>
      </>}
      {failed && <button type="button" onClick={close}>Reintentar cierre</button>}
    </div>
  </dialog>;
}
