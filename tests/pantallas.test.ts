import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fechaCorta, fechaHora, fechasLegibles, periodoCorto } from '../src/utils/fechas.ts';
import { columnaTitulo } from '../src/utils/tablasMoviles.ts';

test('las fechas se leen igual en toda la plataforma', () => {
  assert.equal(fechaCorta('2026-12-04'), '4 dic 2026');
  assert.equal(fechaCorta('2026-12-04T10:00:00Z'), '4 dic 2026');
  assert.equal(fechaCorta('por definir'), 'por definir');
  assert.equal(fechaCorta(undefined), '');
  assert.equal(periodoCorto('2026-12-24', '2026-12-27'), '24 – 27 dic 2026');
  assert.equal(periodoCorto('2026-12-30', '2027-01-02'), '30 dic 2026 – 2 ene 2027');
});

test('las fechas dentro de un texto también se leen bien, sin tocar los códigos', () => {
  assert.equal(fechasLegibles('Reserva del 2026-12-24 al 2026-12-27.'), 'Reserva del 24 dic 2026 al 27 dic 2026.');
  assert.equal(fechasLegibles('Código RES-2026-12-24'), 'Código RES-2026-12-24');
});

test('la hora se muestra en horario de Ecuador', () => {
  assert.equal(fechaHora('2026-12-25T02:10:00Z'), '24 dic 2026, 21:10');
  assert.equal(fechaHora('2026-12-24'), '24 dic 2026');
});

test('la tarjeta del teléfono se titula con la columna que identifica la fila', () => {
  assert.equal(columnaTitulo(['Usuario', 'Contacto', 'Rol']), 0);
  assert.equal(columnaTitulo(['Fecha', 'Número', 'Cliente']), 1);
  assert.equal(columnaTitulo(['', 'Día', 'Total']), 1);
});
