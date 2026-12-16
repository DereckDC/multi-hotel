import { SelectPicker } from "./ui/SelectPicker";
import { Reviews } from "./Reviews";
import React, { useEffect, useState } from "react";
import "./network.css";
const usd = (n: number) => "$" + (n / 100).toFixed(2);
const phases: any = {
  paid: "Pagada",
  held: "Pendiente de pago",
  cancelled: "Cancelada",
  pending: "Por confirmar",
};
export function Network({ request, origin = "", Business, reservation, fixedHotel }: any) {
  const [data, D] = useState<any>(),
    [id, I] = useState(fixedHotel || ""),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [panel, W] = useState<any>(),
    [msg, M] = useState("");
  const staff = data && data.role !== "guest",
    h = data?.hotels.find((x: any) => x.id === id);
  async function run(action = "read", p: any = {}) {
    if (busy) return;
    B(true);
    E("");
    M("");
    try {
      const call = (a: string, v: any = {}) =>
        request({ hotel: id, ...v, action: a });
      const r = await call(action, p);
      if (
        action === "desk" &&
        ["estimate", "inspect", "preview"].includes(p.op)
      )
        return r;
      const d = action === "read" ? r : await call("read");
      const hotel =
        d.stays.find((x: any) => x.id === reservation)?.hotel ||
        p.select ||
        id ||
        d.hotels[0]?.id;
      D(d);
      I(hotel);
      if (d.role !== "guest" && hotel && Business)
        W(await call("desk", { op: "panel", hotel }));
      if (action !== "read") M(r.message || "Cambios registrados");
      return r;
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  useEffect(() => {
    if (!data?.stays.some((t: any) => t.state === "held")) return;
    const timer = setInterval(() => {
      if (!document.hidden) void run();
    }, 15000);
    return () => clearInterval(timer);
  }, [data, busy]);
  const url = (shop: string) => origin + "/?club=" + shop;
  return (
    <section className="netRoot">
      <div className="netHero">
        <small>ROOMIA PMS · RED DE BENEFICIOS</small>
        <h2>{staff ? "Fidelización" : "Mis beneficios"}</h2>
        <p>
          {data?.demo ? "Entorno de práctica · pagos simulados" : "Roomia Club"}{" "}
          {data?.member && " · " + data.member}
        </p>
        <a href={origin + "/?discover"} target="_blank" rel="noreferrer">
          Explorar el mapa ↗
        </a>{" "}
        <button disabled={busy} onClick={() => run()}>
          Actualizar
        </button>
      </div>
      {(error || msg) && (
        <p role="status" className="netNotice">
          {error || msg}
        </p>
      )}
      {data && (
        <fieldset disabled={busy}>
          {!staff && !data.member && (
            <form
              className="netBox"
              onSubmit={(e) => {
                e.preventDefault();
                run("link", {
                  code: new FormData(e.currentTarget).get("code"),
                  consent: true,
                });
              }}
            >
              <h3>Vincular mi cuenta de Club</h3>
              <p>
                Abre tu cuenta de Club y pulsa «Vincular con PMS». El código
                dura cinco minutos.
              </p>
              <a
                href={
                  origin +
                  "/?link" +
                  (data.demo
                    ? "&demo=" +
                      (data.role === "guest" &&
                      location.search.includes("second")
                        ? "otro"
                        : "socia")
                    : "")
                }
                target="_blank"
                rel="noreferrer"
              >
                Obtener código en Club ↗
              </a>
              <input name="code" placeholder="Código de vinculación" required />
              <label>
                <input type="checkbox" required /> Acepto vincular ambas cuentas
                y participar en los programas de mis alojamientos al pagar.
              </label>
              <button>Vincular cuentas</button>
            </form>
          )}
          {!reservation && !fixedHotel && (
            <div className="netTabs">
              {data.hotels.map((x: any) => (
                <button
                  key={x.id}
                  aria-pressed={x.id === id}
                  onClick={() => run("read", { select: x.id })}
                >
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {h && (
            <div key={id}>
              <div className="netBox">
                <small>
                  {h.city} ·{" "}
                  {h.pool ? "Saldo compartido de marca" : "Programa del hotel"}
                </small>
                <h3>{h.name}</h3>
                <Reviews
                  data={h.reviews}
                  name={h.name}
                  save={staff ? null : (p: any) => run("rate", p)}
                />
                {!staff && (
                  <>
                    <strong>
                      {h.balance} {h.mode === "point" ? "puntos" : "sellos"} de{" "}
                      {h.goal} · {h.prize}
                    </strong>
                    <progress value={Math.max(0, h.balance)} max={h.goal} />
                  </>
                )}
                <p>
                  {h.mode === "point"
                    ? h.rate + " puntos por cada " + usd(h.step)
                    : "Un sello por estadía desde " + usd(h.step)}{" "}
                  · Servicios aparte mediante QR
                </p>
                <a
                  href={url(h.pool || h.shop)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Tarjeta y premios ↗
                </a>{" "}
                ·{" "}
                <a href={url(h.shop)} target="_blank" rel="noreferrer">
                  Servicios y cupones ↗
                </a>
                {!staff && (
                  <details>
                    <summary>Movimientos y ranking</summary>
                    {h.history.map((v: any, i: number) => (
                      <p key={i}>
                        {v.action} · {v.reason} · {v.delta}
                      </p>
                    ))}
                    {["points", "prizes"].map((k) => (
                      <div key={k}>
                        <b>{k === "points" ? "Puntos ganados" : "Canjes"}</b>
                        {h.rank?.[k].map((r: any, i: number) => (
                          <p key={r.alias}>
                            {i + 1}. @{r.alias} · {r.value}
                          </p>
                        ))}
                      </div>
                    ))}
                  </details>
                )}
              </div>
              {data.role === "owner" && (
                <details className="netBox">
                  <summary>Saldo de marca y valor del premio</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const target = f.get("target");
                      run(
                        target ===
                          (data.hotels.find((x: any) => x.shop === h.pool)
                            ?.id || id)
                          ? "discount"
                          : "pool",
                        {
                          target,
                          discount: Math.round(Number(f.get("amount")) * 100),
                        },
                      );
                    }}
                  >
                    <label>
                      Usar programa de la misma marca
                      <SelectPicker
                        label="Programa de la marca"
                        name="target"
                        defaultValue={
                          data.hotels.find((x: any) => x.shop === h.pool)?.id ||
                          id
                        }
                      >
                        {data.hotels.map((x: any) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </SelectPicker>
                    </label>
                    <p>
                      Elige el propio hotel para mantener saldo separado. Solo
                      se agrupan estadías y se configura antes de acumular
                      saldo.
                    </p>
                    <label>
                      Descuento en USD al gastar la meta en una reserva
                      <input
                        name="amount"
                        type="number"
                        required
                        min=".01"
                        step=".01"
                        defaultValue={h.discount / 100}
                      />
                    </label>
                    <button>Guardar</button>
                  </form>
                </details>
              )}
              {h.alliances.map((x: any) => (
                <div key={x.offer} className="netBox">
                  <small>ALIADO · {x.name}</small>
                  <h3>{x.title}</h3>
                  {staff ? (
                    ["admin", "owner"].includes(data.role) && (
                      <button
                        onClick={() =>
                          run("alliance", {
                            offer: x.offer,
                            accept: !x.accepted,
                          })
                        }
                      >
                        {x.accepted ? "Retirar alianza" : "Aceptar alianza"}
                      </button>
                    )
                  ) : (
                    <a href={url(x.shop)} target="_blank" rel="noreferrer">
                      Usar en Club ↗
                    </a>
                  )}
                </div>
              ))}
              <div className="netGrid">
                {data.stays
                  .filter(
                    (t: any) =>
                      t.hotel === id && (!reservation || reservation === t.id),
                  )
                  .map((t: any) => (
                    <article className="netBox" key={t.id}>
                      <small>
                        RESERVA {t.id} · {phases[t.state]}{" "}
                        {t.active ? "· En estadía" : ""}
                      </small>
                      <h3>{usd(t.gross - t.discount)}</h3>
                      {t.discount > 0 && (
                        <p>
                          Antes {usd(t.gross)} · Ahorro {usd(t.discount)}
                        </p>
                      )}
                      <p>
                        {t.linked
                          ? "Acreditado · " + t.earned
                          : "Titular sin vincular"}{" "}
                        · Pagado {usd(t.paid)}
                      </p>
                      <a
                        href={
                          origin +
                          "/?discover&city=" +
                          encodeURIComponent(h.city)
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Aliados cercanos ↗
                      </a>
                      {data.demo && t.linked && t.state === "pending" && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const v = new FormData(e.currentTarget).get(
                              "benefit",
                            );
                            run("hold", {
                              id: t.id,
                              reward: v === "prize",
                              offer: v === "prize" ? null : v,
                            });
                          }}
                        >
                          <SelectPicker aria-label="Beneficio" name="benefit">
                            <option value="">Sin beneficio</option>
                            {t.offers.map((o: any) => (
                              <option key={o.id} value={o.id}>
                                {o.title}
                              </option>
                            ))}
                            {t.prize && (
                              <option value="prize">
                                Canjear {t.prize.cost} por{" "}
                                {usd(t.prize.discount)} de descuento
                              </option>
                            )}
                          </SelectPicker>
                          <button>Revisar total</button>
                        </form>
                      )}
                      {data.demo && t.state === "held" && (
                        <>
                          <p>
                            Válido hasta{" "}
                            {new Date(t.until).toLocaleTimeString()}
                          </p>
                          <button onClick={() => run("pay", { id: t.id })}>
                            Simular pago de {usd(t.gross - t.discount)}
                          </button>
                          <button onClick={() => run("fail", { id: t.id })}>
                            Simular fallo y liberar
                          </button>
                        </>
                      )}
                      {staff && data.demo && t.state === "paid" && (
                        <>
                          <button
                            onClick={() =>
                              run(t.active ? "exit" : "enter", { id: t.id })
                            }
                          >
                            {t.active ? "Check-out" : "Check-in"}
                          </button>
                          <button onClick={() => run("cancel", { id: t.id })}>
                            Cancelar y revertir
                          </button>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              run("refund", {
                                id: t.id,
                                amount: Math.round(
                                  Number(
                                    new FormData(e.currentTarget).get("amount"),
                                  ) * 100,
                                ),
                              });
                            }}
                          >
                            <input
                              name="amount"
                              type="number"
                              step=".01"
                              min=".01"
                              max={t.paid / 100}
                              required
                              placeholder="Reembolso USD"
                            />
                            <button>Reembolsar</button>
                          </form>
                        </>
                      )}
                    </article>
                  ))}
              </div>
              {staff && panel && panel.store.id === h.shop && Business && (
                <Business
                  key={id}
                  w={panel}
                  act={(op: string, args: any) => run("desk", { op, args })}
                />
              )}
            </div>
          )}
        </fieldset>
      )}
    </section>
  );
}
