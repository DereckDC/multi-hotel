import { requestEmail } from "../store";
import React from "react";
import { supabase } from "../supabase";
import { rentalPricing } from "../utils/rental";
type RequestRow = {
  id: string;
  hotel: string;
  name: string;
  applicant: string;
  status: string;
  owner: boolean;
  staff: boolean;
  starts: string;
  ends: string;
  months: number;
  expires?: string;
  note: string;
  total: number;
  terms: { rent: number; deposit: number; iva: boolean };
};
export function RentalRequests({
  hotelId,
  client = false,
}: {
  hotelId?: string;
  client?: boolean;
}) {
  const [rows, setRows] = React.useState<RequestRow[]>([]);
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const reload = React.useCallback(async () => {
    const { data, error } = await supabase.rpc("my_rentals");
    if (error) {
      setMessage("No se pudieron consultar los arriendos.");
      return;
    }
    setRows(
      (data || []).filter((a: RequestRow) => !hotelId || a.hotel === hotelId),
    );
  }, [hotelId]);
  React.useEffect(() => {
    void reload();
    const timer = setInterval(reload, 60000);
    return () => clearInterval(timer);
  }, [reload]);
  async function act(a: RequestRow, action: string) {
    const detail =
      action === "paid"
        ? window.prompt(
            "Confirma que recibiste el pago completo de $" +
              a.total.toFixed(2) +
              ". Escribe la referencia verificada (3 a 100 caracteres).",
          )
        : "";
    if (detail === null || busy) return;
    if (
      action === "approve" &&
      !window.confirm(
        "¿Aprobar y bloquear estas fechas por 24 horas para el pago inicial?",
      )
    )
      return;
    setBusy(true);
    const { error } = await supabase.rpc("rental_action", {
      item: a.id,
      action,
      detail,
    });
    setBusy(false);
    if (error) {
      setMessage(
        error.code === "23P01"
          ? "Las fechas ya están bloqueadas."
          : error.message,
      );
      await reload();
      return;
    }
    if (action === "paid" || action === "approve") {
      await requestEmail("booking", a.id);
      window.location.reload();
      return;
    }
    setMessage("Solicitud actualizada.");
    await reload();
  }
  if (!rows.length && !message) return null;
  return (
    <section className="space-y-3 mb-4">
      <h3 className="font-bold text-brand-navy1 text-lg">
        Solicitudes de arriendo
      </h3>
      {message && <p role="status">{message}</p>}
      {rows.map((a) => {
        const bill = rentalPricing(
          Number(a.terms.rent),
          a.terms.iva,
          a.terms.deposit,
        );
        const expired = a.expires && Date.parse(a.expires) <= Date.now();
        const button = (label: string, action: string) => (
          <button
            type="button"
            disabled={busy}
            onClick={() => act(a, action)}
            className="rounded-lg bg-brand-navy1 text-white px-3 py-2 disabled:opacity-50"
          >
            {label}
          </button>
        );
        return (
          <article
            key={a.id}
            className="rounded-xl border bg-white p-4 space-y-2 text-sm break-words"
          >
            <div className="flex flex-wrap justify-between gap-2 font-bold">
              <span>
                {a.name} · {a.starts} → {a.ends}
              </span>
              <span className="capitalize">{a.status}</span>
            </div>
            <p>
              Arrendatario · {a.applicant} · {a.months}{" "}
              {a.months === 1 ? "mes" : "meses"}
            </p>
            <p>
              Renta mensual con IVA ${(bill.total - bill.garantia).toFixed(2)} ·
              Garantía reembolsable ${bill.garantia.toFixed(2)} · Pago inicial $
              {bill.total.toFixed(2)}
            </p>
            {a.note && <p>{a.note}</p>}
            {a.status === "solicitada" && (
              <div className="flex gap-2 flex-wrap">
                {client ? (
                  <>
                    <p>
                      En revisión. Aún no se han bloqueado las fechas ni se
                      requiere pago.
                    </p>
                    {button("Retirar solicitud", "withdraw")}
                  </>
                ) : (
                  a.owner && (
                    <>
                      {button("Aprobar", "approve")}
                      {button("Rechazar", "reject")}
                    </>
                  )
                )}
              </div>
            )}
            {a.status === "aprobada" && a.expires && (
              <>
                <p>
                  {expired
                    ? "Plazo vencido. Verificando el estado del pago."
                    : "Pago hasta " +
                      new Date(a.expires).toLocaleString("es-EC") +
                      ". " +
                      (client
                        ? "Paga con Payphone en la reserva o en recepción."
                        : "")}
                </p>
                {!expired &&
                  !client &&
                  a.staff &&
                  button("Registrar pago verificado", "paid")}
              </>
            )}
            {a.status === "pagada" && (
              <p>
                Para cancelar o acordar una devolución, contacta al propietario.
              </p>
            )}
          </article>
        );
      })}
    </section>
  );
}
