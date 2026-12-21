import { guideEndpoint } from "./PublishedGuide";
import {hotelPoint,mapLink} from "../mapPoint.mjs";
import { MapsReviews } from "./MapsReviews";
import { Reviews } from "./Reviews";
import { alreadyAllowed, invitations } from "./geo.mjs";
import React, { useState, useEffect, useRef } from "react";
import QRCode from "qrcode";
import {
  Wifi,
  House,
  Utensils,
  Waves,
  Car,
  Compass,
  ShoppingBasket,
  Cross,
  MapPin,
  Phone,
  MessagesSquare,
  Star,
  ArrowUpRight,
  ChevronLeft,
  Copy,
  Printer,
  Download,
  Sun,
  Plus,
  Trash2,
  Globe,
  Eye,
  RefreshCw,
  Check,
} from "lucide-react";
import type { Hotel } from "../types";
import "./guide.css";

type Item = {
  id: string;
  cat: number;
  name: string;
  es: string;
  en: string;
  url: string;
  ad: boolean;
};
type Guide = {
  name: string;
  city: string;
  info: string;
  english: string;
  photo: string;
  logo: string;
  color: string;
  address: string;
  phone: string;
  review: string;
  ssid: string;
  items: Item[];
};
type RecordGuide = {
  content: Guide;
  token: string;
  published: boolean;
  wifi: string;
  access_code: string;
  counts: Record<string, number>;
};
export type RequestGuide = (name: string, args: any) => Promise<any>;
const icons = [
  Wifi,
  House,
  Utensils,
  Waves,
  Car,
  Compass,
  ShoppingBasket,
  Cross,
  MapPin,
  Phone,
  MessagesSquare,
  Star,
];
const labels = [
  ["Conexión Wi-Fi", "Wi-Fi access"],
  ["Tu alojamiento", "Your stay"],
  ["Dónde comer", "Dining"],
  ["Playas", "Beaches"],
  ["Transporte", "Transport"],
  ["Tours y experiencias", "Tours & experiences"],
  ["Supermercados", "Groceries"],
  ["Farmacias", "Pharmacies"],
  ["Cómo llegar", "Directions"],
  ["Emergencias", "Emergencies"],
  ["Contactar al anfitrión", "Contact your host"],
  ["Dejar una reseña", "Leave a review"],
];
const searches = [
  "",
  "",
  "restaurantes",
  "playas",
  "taxi",
  "operadores turísticos",
  "supermercados",
  "farmacias",
];
const maps = (q: string) =>
  "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
const safe = (url: string) => {
  try {
    const u = new URL(url);
    return (u.protocol === "https:" ||
      (import.meta.env.MODE === "demo" &&
        u.origin === "http://127.0.0.1:4222")) &&
      !u.username &&
      !u.password
      ? u.href
      : "";
  } catch {
    return "";
  }
};
const phone = (s: string) => s.replace(/\D/g, "").replace(/^0/, "593");
const teal = "#08675d";
function fromHotel(h: Hotel): Guide {
  return {
    name: h.nombre,
    city: h.ciudad || h.ubicacion || "",
    info: [h.descripcion, ...(h.politicas || [])].join("\n"),
    english: "",
    photo: safe(h.portada || h.imagenes?.[0]),
    logo: safe(h.logo),
    color: teal,
    address: h.ubicacion || "",
    phone: h.contacto?.telefono || "",
    review: "",
    ssid: "",
    items: [],
  };
}
const clubOrigin = "https://club.roomiapms.site";
function useListings() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    const reload = () =>
      clubOrigin &&
      fetch(clubOrigin + "/directory")
        .then((r) => r.json())
        .then(setRows)
        .catch(() => setRows([]));
    reload();
    const timer = setInterval(reload, 60000);
    return () => clearInterval(timer);
  }, []);
  return rows;
}
function Sea() {
  return (
    <svg
      className="rg-sea"
      viewBox="0 0 600 250"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="600" height="250" fill="#f4c59c" />
      <circle cx="414" cy="88" r="54" fill="#fff5c4" />
      <path fill="#79afab" d="M0 107H600V250H0Z" />
      <path fill="#377e7d" d="M0 151Q241 119 600 148V250H0Z" />
      <path fill="#e8ce9d" d="M600 140Q589 181 394 198T0 250H600Z" />
      <path
        fill="none"
        stroke="#fff1c9"
        strokeWidth="3"
        d="M385 117h60m-48 8h35m-49 9h61m-48 8h28M600 134Q589 175 394 192T0 244"
      />
      <path fill="#1d605c" d="M600 122L558 99 520 104 474 132H600Z" />
      <path
        fill="none"
        stroke="#194749"
        strokeWidth="3"
        d="M292 54q8 -5 15 1q5 -9 14 -8m-67 32q6 -4 13 0q3 -7 12 -6"
      />
    </svg>
  );
}
async function guideHash(token:string){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token.toLowerCase()));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
export function GuestGuide({ link, rpc }: { link: string; rpc: RequestGuide }) {
  const [g, set] = useState<Guide>(),
    [lang, L] = useState(0),
    [cat, C] = useState(-1),
    [pin, P] = useState(""),
    [pass, W] = useState(""),
    [error, E] = useState(""),
    [msg, M] = useState("");
  const [directions,setDirections]=useState("");
  useEffect(()=>{
    if(cat!==8)return;
    let mounted=true;
    void (async()=>{
      const {supabase}=await import("../supabase");
      const {data}=await supabase.from("hotels").select("googlemapsurl,coordenadas").eq("guide_link_hash",await guideHash(link)).maybeSingle();
      if(mounted)setDirections(mapLink(hotelPoint({...data,googleMapsUrl:data?.googlemapsurl})));
    })().catch(()=>{if(mounted)setDirections("")});
    return ()=>{mounted=false};
  },[cat,link]);

  const directory = useListings();
  const [near, N] = useState<any>();
  useEffect(() => alreadyAllowed(N), []);
  const once = useRef(false);
  const t = (a: string, b: string) => (lang ? b : a);
  const send = (action: string, value = "") =>
    rpc("guide_open", { link, action, value });
  useEffect(() => {
    if (!once.current) {
      once.current = true;
      send("view")
        .then(set)
        .catch(() => E("Guía no disponible · Guide unavailable"));
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang ? "en" : "es";
    if (g) document.title = g.name + " · " + t("Guía", "Guide");
  }, [g, lang]);
  if (!g)
    return (
      <main className="rg-shell">
        <p role="status">{error || "Roomia · …"}</p>
      </main>
    );
  const sponsors = directory.filter(
    (v) =>
      v.sponsored &&
      v.city.trim().toLowerCase() === g.city.trim().toLowerCase(),
  );
  const listFor = (category:number):Item[] => [
    ...g.items.filter(
      (i) => i.cat === 3 && !i.ad && !i.id.startsWith("dc-") && !i.url,
    ),
    ...sponsors.map((p) => ({
      id: "dc-" + p.shop,
      cat: /tour|experiencia|alojamiento/i.test(p.category)
        ? 5
        : /taxi|transporte/i.test(p.category)
          ? 4
          : /farmacia/i.test(p.category)
            ? 7
            : /supermercado/i.test(p.category)
              ? 6
              : 2,
      name: p.name,
      es: p.description,
      en: p.category + " · " + p.address,
      url: clubOrigin + "/?discover&place=" + p.shop,
      ad: true,
    })),
  ].filter((i) => i.cat === category);
  const list = listFor(cat);
  const btn = (href: string, title: string) => (
    <a className="rg-go" href={href} target="_blank" rel="noopener noreferrer">
      {title}
      <ArrowUpRight size={18} />
    </a>
  );
  const nothing = t("Consulta en recepción.", "Please ask at reception.");
  function open(i: number) {
    C(i);
    W("");
    P("");
    M("");
    window.scrollTo(0, 0);
    listFor(i)
      .forEach((a) => void send("show", a.id).catch(() => {}));
  }
  return (
    <main
      className="rg-shell"
      style={{ "--tint": g.color } as React.CSSProperties}
    >
      <div className="rg-page">
        <header className="rg-row">
          <div className="rg-line">
            {safe(g.logo) ? (
              <img className="rg-logo" src={safe(g.logo)} alt="" />
            ) : (
              <Sun />
            )}
            <b>{g.name}</b>
          </div>
          <button className="rg-pill" onClick={() => L(1 - lang)}>
            <Globe size={16} />
            {t("English", "Español")}
          </button>
        </header>
        {cat < 0 ? (
          <>
            <section className="rg-hero">
              {safe(g.photo) ? <img src={safe(g.photo)} alt="" /> : <Sea />}
              <div>
                <small>{t("GUÍA DEL HUÉSPED", "GUEST GUIDE")}</small>
                <h1>
                  {t("Bienvenido a ", "Welcome to ")}
                  {g.city}
                </h1>
                <p>
                  {t(
                    "Tu experiencia comienza aquí.",
                    "Your experience starts here.",
                  )}
                </p>
              </div>
            </section>
            {clubOrigin && (
              <a
                className="rg-go rg-discover"
                href={
                  clubOrigin + "/?discover&city=" + encodeURIComponent(g.city)
                }
                target="_blank"
                rel="noreferrer"
              >
                <Compass />
                <span><strong>Roomia Discover</strong><small>{t("Ver mapa, negocios y ofertas en ", "Explore the map, shops and offers in ")}{g.city}</small></span>
                <ArrowUpRight size={22} />
              </a>
            )}
            <a className="rg-pill" href={clubOrigin + "/?club"} target="_blank" rel="noreferrer">
              {t("Mi tarjeta, beneficios y cupones", "My card, rewards and coupons")} ↗
            </a>
            {invitations(sponsors, near).map((p: any) => (
              <a
                className="rg-go"
                key={"near" + p.shop}
                href={clubOrigin + "/?club=" + p.shop}
              >
                {t("¿Estás en ", "Are you at ")}
                {p.name}? · {t("Abrir Club", "Open Club")}
              </a>
            ))}
            <div className="rg-tiles">
              {labels.map((l, i) => {
                const Icon = icons[i];
                return (
                  <button key={i} onClick={() => open(i)}>
                    <Icon size={23} />
                    <span>{l[lang]}</span>
                  </button>
                );
              })}
            </div>
            {!!sponsors.length && <h2>{t("Negocios y beneficios en ", "Shops and rewards in ")}{g.city}</h2>}
            {sponsors.map((p) => (
              <section className="rg-sponsor" key={p.shop}>
                <a
                  className="rg-row"
                  href={clubOrigin + "/?discover&place=" + p.shop}
                >
                  <b>{p.name}</b>
                  <small>{t("Patrocinado", "Sponsored")}</small>
                </a>
                {p.offers?.map((offer:any) => <a key={offer.id} className="rg-pill"
                  href={clubOrigin + "/?discover&place=" + encodeURIComponent(p.shop)}>
                  {t("Oferta", "Offer")} · {offer.title} ↗
                </a>)}
                <Reviews data={p.reviews} name={p.name} />
                <MapsReviews id={p.shop} origin={clubOrigin} />
                <a className="rg-pill" href={clubOrigin + "/?club=" + p.shop}>
                  {t("Visitar Club y opinar", "Open Club and review")}
                </a>
              </section>
            ))}
          </>
        ) : (
          <>
            <button className="rg-line" onClick={() => open(-1)}>
              <ChevronLeft size={16} />
              {t("Volver a la guía", "Back to guide")}
            </button>
            <section className="rg-detail">
              <h1>{labels[cat][lang]}</h1>
              {cat === 0 &&
                (g.ssid ? (
                  <>
                    <p>
                      {t("Red", "Network")} · {g.ssid}
                    </p>
                    {pass ? (
                      <>
                        <strong className="rg-code">{pass}</strong>
                        <button
                          className="rg-go"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(pass);
                              M(t("Copiada", "Copied"));
                            } catch {
                              M(
                                t(
                                  "Selecciona la clave para copiarla",
                                  "Select password to copy",
                                ),
                              );
                            }
                          }}
                        >
                          <Copy size={17} />
                          {t("Copiar clave", "Copy password")}
                        </button>
                      </>
                    ) : (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          try {
                            const r = await send("wifi", pin);
                            W(r.password);
                            M("");
                          } catch {
                            M(t("Revisa el código", "Check your code"));
                          }
                        }}
                      >
                        <label>
                          {t(
                            "Código entregado por tu anfitrión",
                            "Access code from your host",
                          )}
                          <input
                            required
                            autoComplete="off"
                            value={pin}
                            onChange={(e) => P(e.target.value)}
                          />
                        </label>
                        <button className="rg-go">
                          {t("Ver contraseña", "Show password")}
                        </button>
                      </form>
                    )}
                    <p role="status">{msg}</p>
                  </>
                ) : (
                  nothing
                ))}
              {cat === 1 && (
                <p style={{ whiteSpace: "pre-line" }}>
                  {(lang ? g.english : g.info) || nothing}
                </p>
              )}
              {cat >= 2 && cat <= 7 && (
                <>
                  {list
                    .filter(
                      (a) =>
                        !a.id.startsWith("dc-") ||
                        directory.some((v) => "dc-" + v.shop === a.id),
                    )
                    .map((a) => (
                      <article key={a.id}>
                        {(a.id.startsWith("dc-")
                          ? directory.find((v) => "dc-" + v.shop === a.id)
                              ?.sponsored
                          : a.ad) && (
                          <small>{t("PATROCINADO", "SPONSORED")}</small>
                        )}
                        <h2>{a.name}</h2>
                        <p>{lang ? a.en : a.es}</p>
                        <a
                          className="rg-line"
                          href={safe(a.url) || maps(a.name + " " + g.city)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            void send("click", a.id).catch(() => {})
                          }
                        >
                          {t("Ver más", "Learn more")}
                          <ArrowUpRight size={17} />
                        </a>
                      </article>
                    ))}
                  {btn(
                    maps(searches[cat] + " " + g.city),
                    t("Buscar en el mapa", "Search on map"),
                  )}
                </>
              )}
              {cat === 8 && (
                <>
                  <p>{g.address}</p>
                  {directions ? btn(directions,t("Abrir mapa","Open map")) : <p>{t("Ubicación exacta pendiente de confirmar","Exact location pending confirmation")}</p>}
                </>
              )}
              {cat === 9 && (
                <>
                  <p>
                    {t(
                      "Servicio de emergencias de Ecuador",
                      "Ecuador emergency service",
                    )}
                  </p>
                  {btn("tel:911", t("Llamar al 911", "Call 911"))}
                </>
              )}
              {cat === 10 &&
                (phone(g.phone)
                  ? btn("https://wa.me/" + phone(g.phone), "WhatsApp")
                  : nothing)}
              {cat === 11 &&
                (safe(g.review) ? (
                  btn(safe(g.review), t("Escribir reseña", "Write a review"))
                ) : (
                  <p>
                    {t(
                      "Al finalizar tu estadía entra en Roomia, abre Mis reservas y elige tu alojamiento.",
                      "After checkout, open My bookings in Roomia and choose your stay.",
                    )}{" "}
                    <a href="/">Roomia ↗</a>
                  </p>
                ))}
            </section>
          </>
        )}
        <footer>
          Roomia · {t("Guía digital", "Digital guide")}
          <p>
            {t(
              "Contamos aperturas y clics de forma agregada. Los enlaces externos tienen sus propias políticas.",
              "We count opens and clicks in aggregate. External sites have their own policies.",
            )}
          </p>
        </footer>
      </div>
    </main>
  );
}
export function GuideEditor({
  hotel,
  rpc,
}: {
  hotel: Hotel;
  rpc: RequestGuide;
}) {
  const [g, set] = useState<Guide>(() => fromHotel(hotel)),
    [wifi, W] = useState(""),
    [saved, S] = useState<RecordGuide | null>(null),
    [busy, B] = useState(true),
    [err, E] = useState(""),
    [notice, N] = useState(""),
    [qr, Q] = useState(""),
    [ready, R] = useState(false);
  const directory = useListings();
  const url = saved?.token ? location.origin + "/guia/" + saved.token : "";
  useEffect(() => {
    if (url) QRCode.toDataURL(url, { width: 720, margin: 4 }).then(Q);
  }, [url]);
  function accept(r: RecordGuide) {
    S(r);
    if (r) {
      set(r.content);
      W(r.wifi);
    }
    R(true);
  }
  useEffect(() => {
    rpc("guide_manage", { h: hotel.id })
      .then(accept)
      .catch(() =>
        E(
          "No se pudo cargar la guía. Comprueba los permisos y la instalación.",
        ),
      )
      .finally(() => B(false));
  }, [hotel.id]);
  async function save(published: boolean, rotate = false) {
    if (
      g.items.some((i) => !i.name.trim() || !i.es.trim() || !i.en.trim()) ||
      !g.city.trim() ||
      !g.name.trim() ||
      !g.english.trim() ||
      !g.info.trim()
    ) {
      E("Completa nombre, destino y las descripciones en ambos idiomas.");
      return;
    }
    if (
      [g.logo, g.photo, g.review, ...g.items.map((i) => i.url)].some(
        (u) => u && !safe(u),
      )
    ) {
      E("Usa solo enlaces HTTPS.");
      return;
    }
    if (Boolean(g.ssid) !== Boolean(wifi)) {
      E("Indica tanto la red como su contraseña, o deja ambas vacías.");
      return;
    }
    E("");
    B(true);
    N("");
    try {
      const r = await rpc("guide_manage", {
        h: hotel.id,
        changes: { published, rotate: rotate ? "yes" : "no", content: g, wifi },
      });
      accept(r);
      if(r?.token && !guideEndpoint.startsWith("/")){
        const {supabase}=await import("../supabase");
        const {data,error}=await supabase.from("hotels").update({guide_link_hash:await guideHash(r.token)}).eq("id",hotel.id).select("id").single();
        if(error||!data){E("Guía guardada. Vuelve a guardarla para vincular el mapa del alojamiento.");return;}
      }
      N(published ? "Guía publicada" : "Guía guardada sin publicar");
    } catch {
      E("No se pudo guardar. Revisa los campos y tus permisos.");
    } finally {
      B(false);
    }
  }
  function field(k: keyof Omit<Guide, "items">, l: string, kind = "text") {
    const props = {
      value: g[k],
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => set({ ...g, [k]: e.target.value }),
    };
    return (
      <label>
        {l}
        {kind === "area" ? (
          <textarea {...props} rows={4} />
        ) : (
          <input type={kind} {...props} />
        )}
      </label>
    );
  }
  function update(id: string, props: Partial<Item>) {
    set({
      ...g,
      items: g.items.map((a) => (a.id === id ? { ...a, ...props } : a)),
    });
  }
  return (
    <section className="rg-edit">
      <div className="rg-controls">
        <div className="rg-row">
          <h2>{hotel.nombre}</h2>
          <small>{saved?.published ? "PUBLICADA" : "BORRADOR"}</small>
        </div>
        <p>
          Al publicar, la guía estará disponible en la ficha, en las reservas y mediante el QR.
          Entrega el código de Wi-Fi por separado.
        </p>
        <div className="rg-fields">
          {field("name", "Nombre del alojamiento")}
          {field("city", "Destino")}
          {field("info", "Información · Español", "area")}
          {field("english", "Information · English", "area")}
          {field("address", "Dirección")}<p>Al guardar la guía, el mapa usará el marcador del establecimiento. Los próximos ajustes del punto se actualizarán automáticamente.</p>
          {field("phone", "WhatsApp con prefijo de país")}
          {field("logo", "URL del logo", "url")}
          {field("photo", "URL de la foto de portada", "url")}
          {field("color", "Color de marca", "color")}
          {field("review", "Enlace para reseñas (opcional)", "url")}
          {field("ssid", "Nombre de la red Wi-Fi")}
          <label>
            Contraseña Wi-Fi
            <input
              autoComplete="new-password"
              type="password"
              maxLength={128}
              value={wifi}
              onChange={(e) => W(e.target.value)}
            />
          </label>
        </div>
        {saved && g.ssid && (
          <div className="rg-row">
            <span>
              Código para huéspedes · <b>{saved.access_code}</b>
            </span>
            <button
              className="rg-pill"
              disabled={busy}
              onClick={() => {
                save(saved.published, true);
              }}
            >
              Generar otro código y guardar
            </button>
          </div>
        )}
        <h2>Recomendaciones</h2>
        <a className="rg-pill" href={clubOrigin + "/?panel"} target="_blank" rel="noreferrer">Gestionar negocios en Roomia Club ↗</a>
        <p>
          Los negocios aprobados con patrocinio activo de {g.city} aparecen
          automáticamente.{" "}
          {directory
            .filter((p) => p.sponsored && p.city.trim().toLowerCase() === g.city.trim().toLowerCase())
            .map((p) => p.name)
            .join(" · ")}
        </p>
        <p>
          Solo se publican manualmente playas sin publicidad ni enlaces
          comerciales.
        </p>
        <div className="rg-add">
          {labels.slice(3, 4).map((l, i) => (
            <button
              className="rg-pill"
              key={i}
              onClick={() =>
                set({
                  ...g,
                  items: [
                    ...g.items,
                    {
                      id: crypto.randomUUID(),
                      cat: 3,
                      name: "",
                      es: "",
                      en: "",
                      ad: false,
                      url: "",
                    },
                  ],
                })
              }
            >
              <Plus size={15} />
              {l[0]}
            </button>
          ))}
        </div>
        {g.items.map((a) => (
          <article key={a.id}>
            <div className="rg-row">
              <b>{labels[a.cat][0]}</b>
              <button
                aria-label="Quitar lugar"
                onClick={() =>
                  set({ ...g, items: g.items.filter((b) => b.id !== a.id) })
                }
              >
                <Trash2 size={18} />
              </button>
            </div>
            <div className="rg-fields">
              {(["name", "es", "en"] as const).map((k, i) => (
                <label key={k}>
                  {["Nombre", "Descripción · ES", "Descripción · EN"][i]}
                  <input
                    value={a[k]}
                    onChange={(e) => update(a.id, { [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <p>
              {saved?.counts[a.id + ":show"] || 0} apariciones ·{" "}
              {saved?.counts[a.id + ":click"] || 0} clics
            </p>
          </article>
        ))}
        <div className="rg-save">
          <p role="status">{err || notice}</p>
          <div className="rg-add">
            <button
              disabled={!ready || busy}
              className="rg-go"
              onClick={() => save(true)}
            >
              <Check size={17} />
              Guardar y publicar
            </button>
            <button
              disabled={!ready || busy}
              className="rg-pill"
              onClick={() => save(false)}
            >
              {saved?.published
                ? "Guardar y retirar del público"
                : "Guardar borrador"}
            </button>
          </div>
        </div>
      </div>
      <aside>
        <div className="rg-print">
          <small>GUÍA DIGITAL · GUEST GUIDE</small>
          <h2>{saved?.content.name || hotel.nombre}</h2>
          {qr && saved?.published ? (
            <>
              <img src={qr} alt="QR de la guía" />
              <p>Escanea para explorar · Scan to explore</p>
            </>
          ) : (
            <p>Publica la guía para habilitar el QR.</p>
          )}
        </div>
        {saved?.published && (
          <>
            <a className="rg-go" href={url} target="_blank" rel="noreferrer">
              <Eye size={17} />
              Abrir guía
            </a>
            <div className="rg-add">
              <a download="guia-roomia.png" className="rg-pill" href={qr}>
                <Download size={16} />
                PNG
              </a>
              <button className="rg-pill" onClick={() => window.print()}>
                <Printer size={16} />
                Imprimir
              </button>
            </div>
          </>
        )}
        <div className="rg-row">
          <b>{saved?.counts["guide:view"] || 0} aperturas</b>
          <button
            aria-label="Actualizar estadísticas"
            onClick={() =>
              rpc("guide_manage", { h: hotel.id })
                .then((r) => {
                  if (saved && r) S({ ...saved, counts: r.counts });
                })
                .catch(() => E("No se pudo actualizar"))
            }
          >
            <RefreshCw size={16} />
          </button>
        </div>
        <p>
          Son recuentos de actividad. Una misma persona puede abrir la guía
          varias veces.
        </p>
      </aside>
    </section>
  );
}

const rpc: RequestGuide = async (name, args) => {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (name === "guide_manage" && !guideEndpoint.startsWith("/")) {
    const { supabase } = await import("../supabase");
    const jwt = (await supabase.auth.getSession()).data.session?.access_token;
    if (!jwt) throw Error("Sesión requerida");
    headers.Authorization = "Bearer " + jwt;
  }
  const r = await fetch(guideEndpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ name, args }),
    signal: AbortSignal.timeout(18000),
  });
  if (!r.ok) throw Error("Guía no disponible");
  return r.json();
};
export function HotelGuides({ hotels }: { hotels: Hotel[] }) {
  const [id, select] = useState("");
  const hotel = hotels.find((h) => h.id === id) || hotels[0];
  if (!hotel) return <p>Guarda un alojamiento para crear tu primera guía.</p>;
  return (
    <>
      <div className="rg-add">
        {hotels.map((h) => (
          <button
            key={h.id}
            className="rg-pill"
            aria-pressed={hotel.id === h.id}
            onClick={() => select(h.id)}
          >
            {h.nombre}
          </button>
        ))}
      </div>
      <div key={hotel.id}>
        <GuideEditor hotel={hotel} rpc={rpc} />
      </div>
    </>
  );
}
export default function GuideRoute() {
  return <GuestGuide link={location.pathname.split("/")[2]} rpc={rpc} />;
}
