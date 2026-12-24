import React, { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { friendlyError } from "../utils/errors";
import { SelectPicker } from "./ui/SelectPicker";
import { HotelProgram, RoomiaBenefits } from "./RoomiaBenefits";
import "./clubDesk.css";
const tabs = [
  "Resumen",
  "Clientes frecuentes",
  "Productos y servicios",
  "Puntos y sellos",
  "Premios",
  "Cupones",
  "Campañas",
  "Ranking",
  "Configuración",
];
const origin = "https://club.roomiapms.site";
async function request(payload: any) {
  const jwt = (await supabase.auth.getSession()).data.session?.access_token;
  if (!jwt) throw Error("Vuelve a iniciar sesión en PMS");
  const r = await fetch(origin + "/network", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + jwt,
    },
    body: JSON.stringify({ ...payload, staff: true }),
    signal: AbortSignal.timeout(30000),
  });
  const body = await r.json();
  if (!r.ok || body.error) throw Error(body.error || "Club no disponible");
  return body.data;
}
function Field({ label, name, type = "text", ...rest }: any) {
  return (
    <label>
      {label}
      <input name={name} type={type} required {...rest} />
    </label>
  );
}
function Choice({ label, name, choices, value }: any) {
  return (
    <div>
      {label}
      <SelectPicker label={label} name={name} defaultValue={value}>
        {choices.map(([v, l]: any) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </SelectPicker>
    </div>
  );
}
export function ClubDesk({ hotels, selected, isSuper }: any) {
  const [id, I] = useState(selected || hotels[0]?.id),
    [tab, T] = useState(0);
  useEffect(() => {
    I(selected || hotels[0]?.id);
  }, [selected, hotels[0]?.id]);
  const hotel = hotels.find((h: any) => h.id === id) || hotels[0];
  return (
    <section className="rcDesk">
      <div className="rcHead">
        <div>
          <strong>Roomia Club</strong> · Fidelización
        </div>
        {isSuper && (
          <a href={origin + "/?platform"} target="_blank" rel="noreferrer">
            Moderación y patrocinios ↗
          </a>
        )}
        {hotel && (
          <SelectPicker
            label="Establecimiento"
            value={hotel.id}
            onChange={(e) => I(e.target.value)}
          >
            {hotels.map((h: any) => (
              <option value={h.id} key={h.id}>
                {h.nombre}
              </option>
            ))}
          </SelectPicker>
        )}
      </div>
      <div className="rcTabs">
        {tabs.map((name, i) => (
          <button key={name} aria-pressed={i === tab} onClick={() => T(i)}>
            {name}
          </button>
        ))}
      </div>
      {hotel ? (
        <Program key={hotel.id} hotel={hotel.id} tab={tab} isSuper={isSuper} />
      ) : (
        <p>Registra primero tu alojamiento.</p>
      )}
    </section>
  );
}
function Program({ hotel, tab, isSuper }: any) {
  const [w, W] = useState<any>(),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [msg, M] = useState(""),
    [filter, F] = useState("");
  async function run(op = "panel", args: any = {}) {
    B(true);
    E("");
    M("");
    try {
      if (op !== "panel") {
        await request(
          op === "enrollHotel"
            ? { action: op, hotel, code: args.code }
            : { action: "desk", hotel, op, args },
        );
        M("Operación registrada en Roomia Club.");
      }
      const data = await request({ action: "desk", hotel, op: "panel" });
      W(data);
      return true;
    } catch (e: any) {
      E(friendlyError(e, 'cargar'));
      return false;
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    void run();
  }, [hotel]);
  function form(title: string, fn: any, fields: any, reset = true) {
    return (
      <form
        key={title}
        onSubmit={async (e) => {
          e.preventDefault();
          const target = e.currentTarget;
          const f = Object.fromEntries(new FormData(target));
          if ((await fn(f)) && reset) target.reset();
        }}
      >
        {fields}
        <button type="submit">{title}</button>
      </form>
    );
  }
  const money = (x: any) => Math.round(Number(x) * 100);
  const s = w?.store,
    g = w?.growth,
    owner = w?.owner && !isSuper,
    goods = w?.loyalty?.goods || [],
    rank = w?.loyalty?.rank;
  const kind = tab === 4 ? "reward" : "stamp";
  const offers = g?.offers || [];
  const options = [
    ["Porcentaje", "Porcentaje"],
    ["Descuento fijo", "Descuento fijo en USD"],
    ["Producto gratis", "Producto gratis"],
    ["2×1", "2×1"],
    ["Extra", "Puntos o sellos extra"],
  ];
  return (
    <div className="rcBody">
      <div className="rcHead">
        <h3>{tabs[tab]}</h3>
        <button disabled={busy} onClick={() => run()}>
          Actualizar
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {msg && <p role="status">{msg}</p>}
      {busy && <p>Consultando Club…</p>}
      {!w && !busy && !isSuper && (
        <section>
          <p>Como propietario, genera un código en <a href={origin+"/?panel"} target="_blank" rel="noreferrer">Mi negocio de Club</a>. El hotel se vincula sin otra solicitud y ocupa un cupo cuando esté activo. El perfil de Discover requiere aprobación.</p>
          {form("Vincular hotel",(f:any)=>run("enrollHotel",f),<Field label="Código de Club" name="code"/>)}
        </section>
      )}
      {w?.active===false?<p>Programa pausado. El administrador puede asignar un cupo desde <a href={origin+"/?panel"} target="_blank" rel="noreferrer">Mi negocio en Club</a>. Los saldos se conservan.</p>:w && (
        <fieldset disabled={busy} key={tab}>
          {!owner && (
            <p>
              {isSuper
                ? "Supervisión de solo lectura."
                : "El propietario configura el programa, los premios y los saldos."}
            </p>
          )}
          {tab === 0 && (
            <>
              <div className="rcCounts">
                {[
                  [w.members.length, "Socios"],
                  [
                    w.members.reduce((n: number, m: any) => n + m.redeemed, 0),
                    "Premios entregados",
                  ],
                  [g?.stats.used || 0, "Cupones usados"],
                  [g?.stats.views || 0, "Vistas en Discover"],
                ].map(([n, k]) => (
                  <div key={k}>
                    <b>{n}</b>
                    {k}
                  </div>
                ))}
              </div>
              <h4>{s.name}</h4>
              <p>
                {s.mode === "point"
                  ? s.rate + " punto(s) por cada"
                  : "Un sello por estadía desde"}{" "}
                ${(s.step / 100).toFixed(2)} · Meta de {s.goal} para obtener{" "}
                {s.prize}.
              </p>
              <a
                href={origin + "/?club=" + s.id}
                target="_blank"
                rel="noreferrer"
              >
                Abrir tarjeta en Club ↗
              </a>
            </>
          )}
          {tab === 1 && (
            <>
              <Field
                label="Buscar por nick"
                name="search"
                required={false}
                value={filter}
                onChange={(e: any) => F(e.target.value)}
              />
              {w.members.length === 0 && <p>Todavía no hay afiliaciones.</p>}
              {w.members
                .filter((m: any) =>
                  m.nick.toLowerCase().includes(filter.toLowerCase()),
                )
                .map((m: any) => (
                  <article key={m.uid}>
                    <b>{m.nick}</b> · Saldo {m.balance} / {m.goal} · Canjes{" "}
                    {m.redeemed}
                    {owner && (
                      <details>
                        <summary>Ajustar saldo</summary>
                        {form(
                          "Aplicar ajuste",
                          (f: any) =>
                            run("adjust", {
                              uid: m.uid,
                              delta: Number(f.delta),
                              reason: f.reason,
                            }),
                          <>
                            <Field
                              type="number"
                              name="delta"
                              label="Cantidad con signo"
                            />
                            <Field
                              label="Motivo obligatorio"
                              name="reason"
                              maxLength={180}
                            />
                          </>,
                        )}
                      </details>
                    )}
                  </article>
                ))}
            </>
          )}
          {(tab === 2 || tab === 4) && (
            <>
              {tab === 4 && (
                <p>
                  Premio por alcanzar la meta del alojamiento · {s.prize} (
                  {s.goal}). Puedes editarlo en Puntos y sellos.
                </p>
              )}
              {owner &&
                form(
                  tab === 4
                    ? "Crear premio por puntos"
                    : "Crear producto o servicio",
                  (f: any) =>
                    run("product", {
                      ...f,
                      kind,
                      minimum: money(f.minimum || 0),
                      goal: +f.goal,
                      stock: +f.stock,
                      period: f.period || "all",
                    }),
                  <>
                    <Field
                      label={
                        tab === 4
                          ? "Nombre del premio"
                          : "Nombre del producto o servicio"
                      }
                      name="name"
                    />
                    <Field
                      label={
                        tab === 4
                          ? "Qué se entrega"
                          : "Premio por completar los sellos"
                      }
                      name="prize"
                    />
                    <Field
                      label={
                        tab === 4 ? "Puntos necesarios" : "Sellos necesarios"
                      }
                      type="number"
                      name="goal"
                      min={1}
                    />
                    {tab === 2 && (
                      <>
                        <Choice
                          label="Periodo"
                          name="period"
                          choices={[
                            ["all", "Acumulable"],
                            ["month", "Mes calendario"],
                          ]}
                        />
                        <Field
                          label="Mínimo USD"
                          type="number"
                          min={0}
                          step=".01"
                          defaultValue={0}
                          name="minimum"
                        />
                      </>
                    )}
                    <Field
                      label="Unidades disponibles"
                      type="number"
                      name="stock"
                      min={1}
                    />
                    <Field
                      label="Vence el"
                      type="date"
                      required={false}
                      name="untilDay"
                    />
                    <Field
                      label="Imagen HTTPS"
                      name="photo"
                      type="url"
                      required={false}
                    />
                  </>,
                )}
              {goods
                .filter((x: any) => x.kind === kind)
                .map((x: any) => (
                  <article key={x.id}>
                    <strong>{x.name}</strong> · {x.goal}{" "}
                    {kind === "stamp" ? "sellos" : "puntos"} · {x.prize} ·
                    Disponibles {x.stock} {x.untilDay}
                    {owner &&
                      form(
                        "Guardar disponibilidad",
                        (f: any) =>
                          run("stock", {
                            id: x.id,
                            active: f.active === "yes",
                            stock: +f.stock,
                          }),
                        <>
                          <Field
                            label="Existencias"
                            type="number"
                            name="stock"
                            min={0}
                            defaultValue={x.stock}
                          />
                          <Choice
                            name="active"
                            label="Estado"
                            value={x.active ? "yes" : "no"}
                            choices={[
                              ["yes", "Publicado"],
                              ["no", "Pausado"],
                            ]}
                          />
                        </>,
                        false,
                      )}
                  </article>
                ))}
              {!goods.some((x: any) => x.kind === kind) && (
                <p>Sin elementos registrados.</p>
              )}
            </>
          )}
          {tab === 3 && (
            <>
              {owner ? (
                <HotelProgram key={JSON.stringify(s)} w={w} act={run} />
              ) : (
                <p>
                  Meta {s.goal} · {s.prize}
                </p>
              )}
              {owner &&
                s.mode === "stamp" &&
                form(
                  "Guardar puntos adicionales",
                  (f: any) =>
                    run("pointRules", {
                      step: money(f.step),
                      rate: +f.rate,
                      bonus: +f.bonus,
                    }),
                  <>
                    <Field
                      label="Tramo en USD"
                      name="step"
                      type="number"
                      step=".01"
                      min=".01"
                      defaultValue={w.loyalty.rules.step / 100}
                    />
                    <Field
                      label="Puntos por tramo"
                      name="rate"
                      type="number"
                      min={0}
                      defaultValue={w.loyalty.rules.rate}
                    />
                    <Field
                      label="Puntos por canje"
                      name="bonus"
                      type="number"
                      min={0}
                      defaultValue={w.loyalty.rules.bonus}
                    />
                  </>,
                  false,
                )}
            </>
          )}
          {tab === 5 && (
            <>
              {owner &&
                form(
                  "Publicar cupón",
                  (f: any) =>
                    run("offer", {
                      ...f,
                      private: f.private === "on",
                      value:
                        f.kind === "Descuento fijo" ? money(f.value) : +f.value,
                      minimum: money(f.minimum),
                      limit: 1,
                      cap: +f.cap,
                      days: "0123456",
                      begin: "00:00",
                      end: "23:59",
                    }),
                  <>
                    <Field name="title" label="Título" />
                    <Choice name="kind" label="Beneficio" choices={options} />
                    <Field
                      name="value"
                      label="Valor (1 para 2×1 o producto gratis)"
                      type="number"
                      min=".01"
                      step=".01"
                    />
                    <Field
                      name="minimum"
                      label="Mínimo USD"
                      type="number"
                      min="0"
                      step=".01"
                      defaultValue={0}
                    />
                    <Field
                      name="cap"
                      type="number"
                      min={1}
                      label="Cupo total · un uso por socio"
                    />
                    <Field name="from" label="Desde" type="date" />
                    <Field name="to" label="Hasta" type="date" />
                    <label>
                      <input type="checkbox" name="private" /> Solo
                      destinatarios de campaña
                    </label>
                  </>,
                )}
              {!offers.length && <p>Sin cupones.</p>}
              {offers.map((o: any) => (
                <article key={o.id}>
                  {o.title} · {o.from} — {o.to}{" "}
                  {owner && (
                    <button onClick={() => run("toggle", { id: o.id })}>
                      {o.active ? "Pausar" : "Reactivar"}
                    </button>
                  )}
                </article>
              ))}
            </>
          )}
          {tab === 6 && g && (
            <>
              {!isSuper &&
                form(
                  "Aprobar y enviar en Club",
                  (f: any) => run("campaign", { ...f, approve: true }),
                  <>
                    <Choice
                      name="kind"
                      label="Destinatarios disponibles"
                      choices={[
                        "Bienvenida",
                        "Cumpleaños",
                        "En riesgo",
                        "Inactivos",
                        "Cerca del premio",
                      ].map((k) => [
                        k,
                        k +
                          " (" +
                          g.audience.filter((x: any) => x.tags.includes(k))
                            .length +
                          ")",
                      ])}
                    />
                    <Choice
                      name="offer"
                      label="Oferta"
                      choices={[
                        ["", "Sin cupón"],
                        ...offers
                          .filter((o: any) => o.active)
                          .map((o: any) => [o.id, o.title]),
                      ]}
                    />
                    <Field label="Mensaje" name="body" maxLength={400} />
                  </>,
                )}
              <h4>Historial de envíos en Club</h4>
              {!g.history.length && <p>Sin mensajes enviados.</p>}
              {g.history.map((x: any, i: number) => (
                <article key={i}>
                  {x.kind} · {x.body} ·{" "}
                  {new Date(x.at).toLocaleDateString("es-EC")}
                </article>
              ))}
            </>
          )}
          {tab === 7 &&
            rank &&
            ["points", "prizes"].map((k) => (
              <article key={k}>
                <h4>
                  {k === "points" ? "Puntos ganados" : "Premios canjeados"}
                </h4>
                {!rank[k].length && <p>Sin resultados todavía.</p>}
                {rank[k].map((x: any, i: number) => (
                  <p key={x.alias}>
                    {i + 1}. @{x.alias} · {x.value}
                  </p>
                ))}
              </article>
            ))}
          {tab === 8 && (
            <>
              {!isSuper && (owner || w.manager) && <RoomiaBenefits staff fixedHotel={hotel}/>}
              {owner && (
                <>
                  {form(
                    "Autorizar caja",
                    (f: any) => run("staff", f),
                    <Field label="Correo de caja" name="email" type="email" />,
                  )}
                  {w.staff.map((x: any) => (
                    <article key={x.email}>
                      {x.email}{" "}
                      <button
                        onClick={() =>
                          run("staff", { email: x.email, remove: true })
                        }
                      >
                        Retirar acceso
                      </button>
                    </article>
                  ))}
                </>
              )}
              {g &&
                !isSuper &&
                form(
                  "Guardar segmentación",
                  (f: any) =>
                    run("rules", {
                      kind: f.kind,
                      risk: +f.risk,
                      lost: +f.lost,
                    }),
                  <>
                    <Choice
                      name="kind"
                      value={g.rules.kind}
                      label="Criterio"
                      choices={[
                        ["fixed", "Días fijos"],
                        ["habit", "Frecuencia de compra"],
                      ]}
                    />
                    <Field
                      name="risk"
                      label="En riesgo a los días"
                      type="number"
                      min={1}
                      defaultValue={g.rules.risk}
                    />
                    <Field
                      name="lost"
                      label="Inactivo a los días"
                      type="number"
                      min={2}
                      defaultValue={g.rules.lost}
                    />
                  </>,
                  false,
                )}
              <a href={origin + "/?caja"} target="_blank" rel="noreferrer">
                Ir a caja con una cuenta autorizada ↗
              </a>
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
