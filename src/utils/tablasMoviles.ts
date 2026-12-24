import { useEffect } from 'react';

/** Columna que identifica cada fila: en el teléfono encabeza la tarjeta */
const TITULOS = [/^código/, /^usuario/, /^huésped/, /^unidad/, /^número/];

export function columnaTitulo(columnas: string[]): number {
  const nombres = columnas.map(c => c.trim().toLowerCase());
  for (const patron of TITULOS) {
    const i = nombres.findIndex(n => patron.test(n));
    if (i >= 0) return i;
  }
  return Math.max(0, nombres.findIndex(n => n !== ''));
}

/**
 * En el teléfono las tablas se leen como tarjetas (estilos en index.css, `table[data-tarjetas]`).
 * Copia el título de cada columna en sus celdas y, como al mostrarse en bloques el navegador olvida
 * que es una tabla, lo declara para los lectores de pantalla.
 */
function prepararTablas(raiz: ParentNode) {
  for (const tabla of raiz.querySelectorAll('table')) {
    const cabecera = tabla.tHead?.rows[0];
    if (!cabecera) continue;
    const columnas = [...cabecera.cells].map(c => c.textContent?.trim() ?? '');
    const titulo = columnaTitulo(columnas);
    if (!tabla.hasAttribute('data-tarjetas')) {
      tabla.setAttribute('data-tarjetas', '');
      tabla.setAttribute('role', 'table');
      cabecera.setAttribute('role', 'row');
    }
    for (const c of cabecera.cells) c.setAttribute('role', 'columnheader');
    for (const cuerpo of tabla.tBodies) {
      for (const fila of cuerpo.rows) {
        fila.setAttribute('role', 'row');
        [...fila.cells].forEach((celda, i) => {
          celda.setAttribute('role', 'cell');
          if (celda.colSpan > 1) return;
          celda.setAttribute('data-columna', columnas[i] ?? '');
          celda.toggleAttribute('data-titulo', i === titulo);
        });
      }
    }
  }
}

let campos = 0;

/** Une cada rótulo suelto con el campo que tiene debajo: al tocarlo se enfoca y los lectores lo anuncian */
function unirRotulos(raiz: ParentNode) {
  for (const rotulo of raiz.querySelectorAll('label')) {
    if (rotulo.htmlFor || rotulo.control) continue;
    const vecino = rotulo.nextElementSibling;
    if (!vecino) continue;
    const dentro = vecino.matches('input, textarea') ? [vecino] : [...vecino.querySelectorAll('input:not([type=hidden]), textarea')];
    const campo = dentro.length === 1 ? (dentro[0] as HTMLInputElement) : null;
    if (!campo || campo.labels?.length) continue;
    campo.id ||= `campo-${++campos}`;
    rotulo.htmlFor = campo.id;
  }
}

/** Mantiene lo anterior al día mientras la aplicación cambia de pantalla */
export function useAyudasDePantalla() {
  useEffect(() => {
    let pendiente = 0;
    const preparar = () => {
      pendiente = 0;
      prepararTablas(document);
      unirRotulos(document);
    };
    const observador = new MutationObserver(() => {
      pendiente ||= requestAnimationFrame(preparar);
    });
    observador.observe(document.body, { childList: true, subtree: true });
    preparar();
    return () => {
      observador.disconnect();
      cancelAnimationFrame(pendiente);
    };
  }, []);
}
