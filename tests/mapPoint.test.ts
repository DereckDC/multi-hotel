import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extract,
  hotelPoint,
  mapLink,
  resolveShort,
} from "../src/mapPoint.mjs";
const p = { lat: -2.22, lng: -80.97 };
test("Maps prefiere el destino al centro y admite coordenadas y embeds", () => {
  for (const s of [
    "-2.22, -80.97",
    "https://maps.google.com/maps?q=-2.22%2C-80.97",
    "https://www.google.com/maps/dir/?api=1&destination=-2.22,-80.97",
    "https://www.google.com/maps/place/Demo/@-2.21,-80.96,17z/data=!3d-2.22!4d-80.97",
    '<iframe src="https://www.google.com/maps/embed?pb=!2d-80!3d-2!3d-2.22!4d-80.97"></iframe>',
  ])
    assert.deepEqual(extract(s), p, s);
  assert.deepEqual(extract(mapLink(p, true)), p);
  assert.deepEqual(
    hotelPoint({
      googleMapsUrl: mapLink(p),
      coordenadas: { lat: 19.4273, lng: -99.1676 },
    }),
    p,
  );
});
test("No inferir una entrada desde una vista, un nombre o coordenadas de ejemplo", () => {
  for (const s of [
    "https://www.google.com/maps/@-2.21,-80.96,17z",
    "https://www.google.com/maps?q=SM+Suites",
    "https://www.google.com/maps/embed?pb=!2d-80!3d-2!2sExample",
    "91,1",
    "1,181",
    "0,0",
    "19.4273,-99.1676",
    "-1.8312,-78.1834",
    "-0.1807,-78.4678",
    "https://example.org/?q=-2.22,-80.97",
  ])
    assert.equal(extract(s), null, s);
  assert.equal(
    hotelPoint({ coordenadas: { lat: 19.4273, lng: -99.1676 } }),
    null,
  );
});
test("Redirección corta solo a Maps", async () => {
  const link = "https://maps.app.goo.gl/Prueba";
  assert.deepEqual(
    await resolveShort(link, async () => Response.redirect(mapLink(p))),
    p,
  );
  let count = 0;
  assert.equal(
    await resolveShort(link, async () => {
      count++;
      return Response.redirect("https://example.org/maps?q=-2.22,-80.97");
    }),
    null,
  );
  assert.equal(count, 1);
});
