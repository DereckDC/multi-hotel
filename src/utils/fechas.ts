const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** «2026-12-24» (o un ISO que empiece así) → «24 dic 2026». Si no es una fecha, devuelve el mismo texto. */
export function fechaCorta(ymd?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || '');
  const mes = m && MESES[Number(m[2]) - 1];
  return m && mes ? `${Number(m[3])} ${mes} ${m[1]}` : ymd || '';
}

/** Estadía en una línea: «24 – 27 dic 2026», «30 dic 2026 – 2 ene 2027» */
export function periodoCorto(entrada?: string | null, salida?: string | null): string {
  const [a, b] = [fechaCorta(entrada), fechaCorta(salida)];
  const [d1, ...resto1] = a.split(' ');
  const [, ...resto2] = b.split(' ');
  return resto1.length === 2 && resto1.join(' ') === resto2.join(' ') ? `${d1} – ${b}` : `${a} – ${b}`;
}

/** Fecha con hora de Ecuador: «24 dic 2026, 15:10» */
export function fechaHora(iso?: string | null): string {
  const d = new Date(iso || '');
  if (!iso || !iso.includes('T') || isNaN(d.getTime())) return fechaCorta(iso);
  const local = new Date(d.getTime() - 5 * 3600000).toISOString();
  return `${fechaCorta(local)}, ${local.slice(11, 16)}`;
}

/** Cambia las fechas técnicas que haya dentro de un texto guardado («del 2026-12-24 al…») */
export function fechasLegibles(texto?: string | null): string {
  return (texto || '').replace(/(?<![\w-])\d{4}-\d{2}-\d{2}(?![\w-])/g, fecha => fechaCorta(fecha));
}
