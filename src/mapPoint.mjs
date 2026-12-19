export function point(lat, lng) {
  if (
    ![lat, lng].every(
      (v) =>
        typeof v === "number" ||
        (typeof v === "string" && /^-?\d+(?:\.\d+)?$/.test(v.trim())),
    )
  )
    return null;
  lat = Number(lat);
  lng = Number(lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  )
    return null;
  if (
    [
      "19.4273,-99.1676",
      "-1.8312,-78.1834",
      "-0.1807,-78.4678",
      "0,0",
    ].includes(lat + "," + lng)
  )
    return null;
  return { lat, lng };
}
export function pair(s) {
  const m = String(s || "")
    .trim()
    .match(/^(?:loc:)?(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/i);
  return m ? point(m[1], m[2]) : null;
}
export function mapsURL(raw) {
  if (typeof raw !== "string" || raw.length > 8192) return null;
  const s = (
    raw.match(/^\s*<iframe\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/i)?.[1] || raw
  )
    .replaceAll("&amp;", "&")
    .trim();
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" || u.username || u.password || u.port)
      return null;
    if (
      (u.hostname === "maps.app.goo.gl" &&
        /^\/[A-Za-z0-9_-]+\/?$/.test(u.pathname)) ||
      (u.hostname === "goo.gl" &&
        /^\/maps\/[A-Za-z0-9_-]+\/?$/.test(u.pathname))
    )
      return u;
    if (
      /^(?:(?:maps|www)\.)?google\.com(?:\.ec)?$/.test(u.hostname) &&
      (u.hostname.startsWith("maps.") || /^\/maps(?:\/|$)/.test(u.pathname))
    )
      return u;
  } catch {}
  return null;
}
export const shortLink = (u) =>
  u?.hostname === "maps.app.goo.gl" || u?.hostname === "goo.gl";
export function extract(raw) {
  const direct = pair(raw);
  if (direct) return direct;
  const u = mapsURL(raw);
  if (!u || shortLink(u)) return null;
  for (const k of ["destination", "query", "q", "daddr"]) {
    const p = pair(u.searchParams.get(k));
    if (p) return p;
  }
  let data;
  try {
    data = decodeURIComponent(u.pathname + u.search);
  } catch {
    return null;
  }
  const markers = [
    ...data.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)(?=!|[/?&#]|$)/g),
  ];
  const pin = markers.at(-1);
  if (pin) return point(pin[1], pin[2]);
  // A viewport alone cannot identify a property entrance.
  const place = data.match(/\/maps\/place\/([^/]+)/);
  return place ? pair(place[1].replaceAll("+", " ")) : null;
}
export function hotelPoint(h) {
  return (
    extract(h?.googleMapsUrl) || point(h?.coordenadas?.lat, h?.coordenadas?.lng)
  );
}
export function mapLink(p, embed = false) {
  return p
    ? "https://maps.google.com/maps?q=" +
        p.lat +
        "," +
        p.lng +
        (embed ? "&z=17&output=embed" : "")
    : "";
}
export async function resolveShort(raw, request = fetch) {
  let url = mapsURL(raw);
  if (!shortLink(url)) return null;
  for (let n = 0; n < 5; n++) {
    const hit = extract(url.href);
    if (hit) return hit;
    const res = await request(url.href, {
      redirect: "manual",
      signal: AbortSignal.timeout(4000),
      headers: { "Accept-Language": "es-EC,es;q=0.9" },
    });
    await res.body?.cancel();
    const to = res.headers.get("location");
    if (!to || res.status < 300 || res.status >= 400) return null;
    url = mapsURL(new URL(to, url).href);
    if (!url) return null;
  }
  return extract(url.href);
}
