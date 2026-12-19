import type { Hotel, Room } from "../types";
export type Listing = {
  tipoEstablecimiento?: string;
  finalidad?: string;
  detallesInmueble?: { modalidad?: string } | null;
};
export function monthly(h?: Listing | null) {
  return (
    !!h &&
    ["casa", "departamento"].includes(h.tipoEstablecimiento || "") &&
    h.finalidad === "alquiler" &&
    h.detallesInmueble?.modalidad !== "noche"
  );
}
export function activeExtras<T extends { estado?: string; precio: number }>(
  h?: Listing | null,
  items?: T[],
) {
  return monthly(h)
    ? []
    : (items || []).filter(
        (s) =>
          s.estado === "activo" && Number.isFinite(s.precio) && s.precio >= 0,
      );
}

export function propertyRoom(h?: Hotel): Room | undefined {
  const d = h?.detallesInmueble;
  if (
    !h ||
    !["casa", "departamento"].includes(h.tipoEstablecimiento || "") ||
    h.finalidad !== "alquiler" ||
    !d ||
    !Number.isFinite(d.precio) ||
    !(Number(d.precio) > 0) ||
    !Number.isInteger(d.capacidad) ||
    !(Number(d.capacidad) > 0)
  )
    return;
  return {
    id: "room-full-" + h.id,
    hotelId: h.id,
    nombre: h.nombre,
    numero: "",
    tipo: "Inmueble completo",
    precio: Number(d.precio),
    capacidad: Number(d.capacidad),
    camas: 0,
    descripcion: h.descripcion,
    imagenes: h.imagenes,
    servicios: h.servicios,
    estado: "disponible",
    adicionarIva: d.adicionarIva ?? h.adicionarIva,
  };
}
