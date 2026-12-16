import React, { useEffect, useState } from "react";
export function MapsReviews({
  id,
  origin = "",
}: {
  id?: string;
  origin?: string;
}) {
  const [state, set] = useState<any>();
  const url = origin + "/api/maps?id=" + encodeURIComponent(id || "");
  useEffect(() => {
    set(undefined);
    if (!id) return;
    const ctl = new AbortController();
    fetch(url, { signal: ctl.signal })
      .then(async (r) => {
        if (
          r.status === 200 &&
          r.headers.get("content-type")?.includes("application/json") &&
          !ctl.signal.aborted
        ) {
          const info = await r.json();
          if (!ctl.signal.aborted)
            set({ url, external: info.url, enabled: info.enabled });
        }
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [url, id]);
  if (!state || state.url !== url) return null;
  const load = async () => {
    set({ ...state, busy: true });
    try {
      const r = await fetch(url + "&list=1");
      if (r.status !== 200) throw Error();
      set({ ...state, busy: false, data: await r.json() });
    } catch {
      set({ ...state, busy: false, error: true });
    }
  };
  const d = state.data;
  return (
    <section
      aria-label="Opiniones de Google Maps"
      style={{
        overflowWrap: "anywhere",
        paddingBlock: 12,
        borderBlock: "1px solid #ddd",
      }}
    >
      {state.external && (
        <a href={state.external} target="_blank" rel="noreferrer">
          Leer reseñas en Google Maps ↗
        </a>
      )}
      {!state.enabled ? null : !d ? (
        <button type="button" disabled={state.busy} onClick={load}>
          {state.busy
            ? "Consultando…"
            : state.error
              ? "Reintentar consulta de Google Maps"
              : "Ver reseñas de Google Maps"}
        </button>
      ) : (
        <>
          <a
            href={d.url}
            target="_blank"
            rel="noreferrer"
            style={{
              fontFamily: "Arial,sans-serif",
              color: "#5e5e5e",
              background: "white",
              padding: 4,
            }}
          >
            Google Maps
          </a>{" "}
          · Por relevancia
          {d.credits.map((x: any, i: number) => (
            <a key={i} href={x.url} target="_blank" rel="noreferrer">
              {" "}
              {x.name}
            </a>
          ))}
          {!d.reviews.length && <p>Sin reseñas disponibles en Google Maps.</p>}
          {d.reviews.map((r: any, i: number) => (
            <article key={i} style={{ marginBlock: 14 }}>
              <a href={r.profile} target="_blank" rel="noreferrer">
                {r.photo && (
                  <img
                    src={r.photo}
                    alt=""
                    referrerPolicy="no-referrer"
                    width={28}
                    height={28}
                    style={{
                      display: "inline",
                      borderRadius: "50%",
                      marginRight: 6,
                    }}
                  />
                )}
                <strong>{r.name}</strong>
              </a>{" "}
              · {r.stars}/5
              <div>
                <small>
                  Desde Google Maps{" "}
                  {r.date &&
                    " · " + new Date(r.date).toLocaleDateString("es-EC")}
                </small>
              </div>
              <p style={{ whiteSpace: "pre-wrap" }}>{r.text}</p>
              <a target="_blank" rel="noreferrer" href={r.url || d.url}>
                Ver en Google Maps
              </a>
              {r.report && (
                <>
                  {" "}
                  ·{" "}
                  <a target="_blank" rel="noreferrer" href={r.report}>
                    Reportar
                  </a>
                </>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
