import { test } from "node:test";
import assert from "node:assert/strict";
import {
  monthly,
  activeExtras,
  propertyRoom,
} from "../src/utils/bookingFlow.ts";
import { rentalPricing } from "../src/utils/rental.ts";
import { itemsDeReserva } from "../supabase/functions/_shared/sri/reserva.ts";
import type { Hotel } from "../src/types";
const h = {
  id: "house",
  tipoEstablecimiento: "casa",
  finalidad: "alquiler",
  detallesInmueble: { precio: 100, capacidad: 3 },
} as Hotel;
const items = [
  { precio: 2, estado: "activo" },
  { precio: 1, estado: "inactivo" },
];
test("Los arriendos actuales siguen por mes y nunca incluyen extras", () => {
  assert.ok(monthly(h));
  assert.deepEqual(activeExtras(h, items), []);
  assert.equal(propertyRoom(h)?.capacidad, 3);
  assert.equal(propertyRoom({ ...h, detallesInmueble: undefined }), undefined);
});
test("Casas por noche y hoteles solo ofrecen servicios habilitados", () => {
  const night = { ...h, detallesInmueble: { modalidad: "noche" } };
  assert.equal(monthly(night), false);
  assert.deepEqual(activeExtras(night, items), items.slice(0, 1));
  assert.deepEqual(activeExtras({ tipoEstablecimiento: "hotel" }, []), []);
});
test("La garantía contractual se separa del valor facturable incluso si el precio cambió", () => {
  for (const n of [1, 2, 3]) {
    const r = rentalPricing(100, true, n);
    assert.equal(r.total, 115 + 100 * n);
    const f = itemsDeReserva({
      id: "test",
      total: r.total,
      subtotal: r.subtotal,
      impuestos: r.tax,
      noches: 90,
      servicios: [],
      esAlquiler: true,
      precioPropiedad: 800,
      deposito: r.garantia,
    });
    assert.equal(f.total, 115);
    assert.equal(f.garantia, n * 100);
  }
});
