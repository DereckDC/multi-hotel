import { distanceKm } from './geo.mjs';
import { hotelPoint, point } from '../mapPoint.mjs';

export const businessSections = [2, 4, 5, 6, 7, 12];
export const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

export function guideCategory(category) {
  const tag = normalize(category);
  if (/taxi|transporte|traslado|movilidad|alquiler de (autos|vehiculos)|renta de autos/.test(tag)) return 4;
  if (/farmacia|botica/.test(tag)) return 7;
  if (/supermercado|minimarket|minimercado|abarrotes|viveres/.test(tag)) return 6;
  if (/tour|experiencia|excursion|aventura|turis|surf|buceo|paseo|operador|museo|actividad/.test(tag)) return 5;
  if (/comida|restaurant|cafe|helad|bar\b|gastronom|cevich|pizzeria|pasteler|panader|asadero|marisc|parrill|hamburg|sushi|bistro|dulce|postre|bebida/.test(tag)) return 2;
  return 12;
}

// Se conservan solo identificadores. Los datos y la vigencia vienen siempre del directorio actual.
export function guideDirectory(rows, name, city) {
  return rows.filter(row => row.sponsored === true && row.shop && !(
    normalize(name) && normalize(city) && normalize(name) === normalize(row.name) &&
    normalize(city) === normalize(row.city) &&
    /^(alojamiento|hotel|hostal|hospedaje|hosteria|resort)$/.test(normalize(row.category))
  ));
}

export function guideShops(rows, city, selection, name) {
  const live = guideDirectory(rows,name,city);
  if (selection === undefined) return live.filter(row => normalize(city) && normalize(row.city) === normalize(city));
  const byId = new Map(live.map(row => [row.shop, row]));
  return [...new Set(selection)].map(id => byId.get(id)).filter(Boolean);
}

export function nearestShops(rows, hotel) {
  const center = hotelPoint(hotel);
  return rows.filter(row => row.sponsored === true && row.shop).map(row => {
    const coords = point(row.lat, row.lng);
    const km = center && coords ? distanceKm(coords, { latitude:center.lat, longitude:center.lng }) : null;
    return { ...row, km, section:guideCategory(row.category) };
  }).sort((a,b) => (a.km ?? Infinity) - (b.km ?? Infinity) || a.name.localeCompare(b.name,'es'));
}
