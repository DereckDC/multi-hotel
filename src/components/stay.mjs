export function bookingTab(r) {
  if (r.estado === "ocupada") return "En estadía";
  return ["cancelada","finalizada"].includes(r.estado) ? "Historial" : "Próximas";
}
// Las notas antiguas pueden omitir los importes. Nunca sumamos las notas a los cobros.
export function paymentSummary(bookings, transactions) {
  const totals = new Map();
  for (const tx of transactions) {
    const paid = tx.status === 'completado' && Number.isFinite(tx.amount)
      ? Math.round(tx.amount * 100) : 0;
    totals.set(tx.reservationId, (totals.get(tx.reservationId) ?? 0) + paid);
  }
  return bookings.map(r => {
    if (!totals.has(r.id) || !['confirmada','ocupada'].includes(r.estado)) return r;
    const amount = totals.get(r.id);
    const due = Math.max(0,Math.round(r.total * 100) - amount);
    const conflict = (r.montoPagado != null && Math.round(r.montoPagado*100)!==amount) ||
      (r.montoPendiente != null && Math.round(r.montoPendiente*100)!==due);
    if (conflict) return {...r, paymentMismatch:true};
    return {...r,montoPagado:amount/100,montoPendiente:due/100};
  });
}
export function paidStay(r) {
  const cents = n => Number.isFinite(n) ? Math.round(n * 100) : NaN;
  return !r.paymentMismatch && ["confirmada","ocupada"].includes(r.estado) &&
    r.reservationType !== "venta" && r.reservationType !== "alquiler_mensual" &&
    cents(r.total) > 0 && cents(r.montoPagado) >= cents(r.total) &&
    (r.montoPendiente === undefined || cents(r.montoPendiente) === 0);
}
export function stayProgram(data, reservation, hotel) {
  if(data?.role !== "guest" || !hotel || !reservation) return;
  const stay = data.stays?.find(s => s.id === reservation);
  if (!stay || stay.hotel !== hotel || stay.state !== "paid" ||
      !Number.isSafeInteger(stay.paid) || stay.paid <= 0 ||
      !Number.isSafeInteger(stay.gross) || stay.gross <= 0 ||
      !Number.isSafeInteger(stay.discount ?? 0) ||
      stay.paid + (stay.discount ?? 0) < stay.gross) return;
  return data.hotels?.find(h => h.id === hotel && !h.pool && h.shop);
}
