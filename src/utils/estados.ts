import type { ReservationStatus, UserRole } from '../types';

/** Nombres que ven las personas para los estados y roles guardados */
export const ESTADO_RESERVA: Record<ReservationStatus, string> = {
  pendiente: 'Pendiente de pago',
  confirmada: 'Confirmada',
  ocupada: 'En estadía',
  finalizada: 'Finalizada',
  cancelada: 'Cancelada'
};

export const ROL: Record<UserRole, string> = {
  super_admin: 'Superadministrador',
  hotel_admin: 'Administrador',
  recepcionista: 'Recepción',
  cliente: 'Cliente'
};
