import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  extract,
  hotelPoint,
  mapLink,
  mapsURL,
  shortLink,
  point,
} from "../mapPoint.mjs";
import type { Hotel } from "../types";
type Pin = { lat: number; lng: number };
export function MapEditor({
  hotel,
  update,
}: {
  hotel: Hotel;
  update: React.Dispatch<React.SetStateAction<Hotel | null>>;
}) {
  const box = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    marker = useRef<L.Marker | null>(null);
  const initial = hotelPoint(hotel);
  const [raw, setRaw] = useState(hotel.googleMapsUrl || ""),
    [note, setNote] = useState("");
  const request = useRef(0);
  const pin = hotelPoint(hotel);
  function choose(p: Pin | null) {
    request.current++;
    const url = mapLink(p);
    update((h) => h && { ...h, coordenadas: p, googleMapsUrl: url });
    setRaw(url);
    setNote(
      p ? "Comprueba el marcador antes de guardar." : "Ubicación sin definir.",
    );
  }
  useEffect(() => {
    const m = L.map(box.current!, { scrollWheelZoom: false }).setView(
      initial || [-1.5, -78.6],
      initial ? 17 : 6,
    );
    map.current = m;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    m.on("click", (e) =>
      choose(point(+e.latlng.lat.toFixed(7), +e.latlng.wrap().lng.toFixed(7))),
    );
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current!);
    return () => {
      request.current++;
      resize.disconnect();
      m.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    marker.current?.remove();
    marker.current = null;
    if (!pin) return;
    const icon = L.divIcon({
      className: "",
      html: '<div style="background:#b33b21;width:26px;height:26px;transform:rotate(-45deg);border-radius:50% 50% 50% 0;border:3px solid white;box-shadow:0 2px 6px #0007"></div>',
      iconSize: [26, 26],
      iconAnchor: [13, 31],
    });
    const mk = L.marker(pin, {
      draggable: true,
      icon,
      title: "Arrastra para ajustar",
    }).addTo(m);
    mk.on("dragend", () => {
      const p = mk.getLatLng().wrap();
      choose(point(+p.lat.toFixed(7), +p.lng.toFixed(7)));
    });
    marker.current = mk;
    m.setView(pin, Math.max(17, m.getZoom()));
  }, [pin?.lat, pin?.lng]);
  async function input(value: string) {
    const n = ++request.current;
    if (!value.trim()) {
      choose(null);
      return;
    }
    const p = extract(value);
    if (p) {
      choose(p);
      return;
    }
    setRaw(value);
    update((h) => h && { ...h, coordenadas: null, googleMapsUrl: value });
    const url = mapsURL(value);
    if (shortLink(url)) {
      setNote("Buscando el marcador…");
      try {
        const response = await fetch("/api/map-pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: url!.href }),
          signal: AbortSignal.timeout(12000),
        });
        const result = await response.json();
        if (n !== request.current) return;
        const pos = point(result.lat, result.lng);
        if (response.ok && pos) {
          choose(pos);
          return;
        }
      } catch {}
    }
    if (n === request.current)
      setNote(
        "No se pudo identificar un marcador exacto. Selecciona el punto en el mapa o pega latitud, longitud.",
      );
  }
  return (
    <div className="col-span-full min-w-0 space-y-2 text-xs">
      <label className="block font-semibold">
        Ubicación exacta de Google Maps
        <input
          className="mt-1 w-full rounded-lg border p-3 text-sm"
          value={raw}
          placeholder="Pega un enlace, iframe o latitud, longitud"
          onFocus={(e) => e.target.select()}
          onChange={(e) => void input(e.target.value)}
        />
      </label>
      <p>
        Toca el mapa para colocar el marcador o arrástralo hasta la entrada.
        Puedes pegar las coordenadas que aparecen al hacer clic derecho en
        Google Maps.
      </p>
      <div
        ref={box}
        className="relative z-0 h-72 w-full rounded-xl border"
        aria-label="Mapa de ubicación del establecimiento"
      />
      <div className="flex flex-wrap items-center gap-3">
        {pin ? (
          <a
            className="text-teal-800 underline"
            href={mapLink(pin)}
            target="_blank"
            rel="noreferrer"
          >
            Ver en Google Maps · {pin.lat}, {pin.lng}
          </a>
        ) : (
          <b>Sin punto confirmado</b>
        )}
        <button
          type="button"
          className="rounded-lg border px-3 py-2"
          onClick={() => choose(null)}
        >
          Quitar ubicación
        </button>
      </div>
      <p role="status">{note}</p>
    </div>
  );
}
