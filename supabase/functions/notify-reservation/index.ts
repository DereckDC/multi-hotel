// La sesión permite solicitar un aviso. El servidor controla todo su contenido.
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SEND_EMAIL_URL =
  Deno.env.get("ROOMIA_SEND_EMAIL_URL") ??
  "https://www.roomiapms.site/api/send-email";

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, content-type, x-client-info, apikey",
};

const EMAIL_REGEX =
  /^[^\s@<>,;:"'()\[\]\\]+@[^\s@<>,;:"'()\[\]\\]+\.[^\s@<>,;:"'()\[\]\\]{2,}$/;
const MAX_AGE_MS = 60 * 60 * 1000; // el huésped solo puede pedir el aviso en la primera hora

const STAFF_ROLES = ["hotel_admin", "recepcionista"];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS,
    },
  });
}

const isValidEmail = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length <= 254 && EMAIL_REGEX.test(v.trim());

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { error: "Método no permitido" });

  // Usuario que llama (la sesión de Supabase de la app)
  const token = (req.headers.get("authorization") ?? "").replace(
    /^Bearer\s+/i,
    "",
  );
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth?.user) return json(401, { error: "Sesión no válida" });
  const userId = auth.user.id;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Cuerpo no válido" });
  }
  const reservationId =
    typeof body.reservationId === "string" ? body.reservationId.trim() : "";
  if (!reservationId || reservationId.length > 128)
    return json(400, { error: "Reserva inválida" });
  const { data: reservation } = await admin
    .from("reservations")
    .select(
      "id, hotelid, guestid, created_at, estado, fechaentrada, fechasalida, total, reservation_type",
    )
    .eq("id", reservationId)
    .maybeSingle();
  if (!reservation) return json(404, { error: "Reserva no encontrada" });

  // Solo el huésped de la reserva o el personal de ese hotel
  const { data: caller } = await admin
    .from("users")
    .select("rol, hotelid")
    .eq("estado", "activo")
    .eq("id", userId)
    .maybeSingle();
  if (!caller || reservation.estado !== "pendiente")
    return json(403, { error: "Aviso no disponible" });
  const { data: property } = await admin
    .from("hotels")
    .select("owner_id")
    .eq("id", reservation.hotelid)
    .single();
  const role = caller?.rol ?? "cliente";
  const isGuest = reservation.guestid === userId;
  const isStaff =
    role === "super_admin" ||
    (STAFF_ROLES.includes(role) &&
      (caller.hotelid === reservation.hotelid ||
        property?.owner_id === userId));
  if (!isGuest && !isStaff)
    return json(403, { error: "No puedes avisar de esta reserva" });

  // Destinatarios
  const [{ data: admins }, { data: hotel }, { data: owner }] =
    await Promise.all([
      admin
        .from("users")
        .select("email")
        .eq("rol", "hotel_admin")
        .eq("estado", "activo")
        .eq("hotelid", reservation.hotelid),
      admin
        .from("hotels")
        .select("contacto")
        .eq("id", reservation.hotelid)
        .maybeSingle(),
      admin
        .from("hotel_owners")
        .select("email")
        .eq("hotel_id", reservation.hotelid)
        .maybeSingle(),
    ]);
  const candidates = [
    ...(admins ?? []).map((a: { email: string | null }) => a.email),
    (hotel?.contacto as Record<string, unknown> | null)?.email,
    owner?.email,
  ];
  const recipients = [
    ...new Set(
      candidates.filter(isValidEmail).map((e) => e.trim().toLowerCase()),
    ),
  ];
  if (!recipients.length) return json(409, { error: "Faltan destinatarios" });
  const createdAt = reservation.created_at
    ? new Date(reservation.created_at).getTime()
    : 0;
  if (!isStaff && (!createdAt || Date.now() - createdAt > MAX_AGE_MS)) {
    return json(409, { error: "La reserva ya no admite avisos" });
  }

  const monthly=reservation.reservation_type==="alquiler_mensual";
  const subject = monthly?"Roomia PMS · Arriendo aprobado":"Roomia PMS · Nueva reserva pendiente";
  const text =
    (monthly?"Arriendo aprobado. Inicio ":"Nueva reserva del ") +
    reservation.fechaentrada +
    (monthly?" · Fin ":" al ") +
    reservation.fechasalida +
    ". Total USD " +
    Number(reservation.total).toFixed(2) +
    (monthly?". El arrendatario dispone de 24 horas desde la aprobación para pagar el primer mes y la garantía.":". Revisa el panel de reservas.");
  let sent = 0,
    failed = 0;
  await Promise.all(
    recipients.map(async (to) => {
      const { data: ticket, error } = await admin.rpc("roomia_claim_notice", {
        booking_id: reservation.id,
        destination: to,
      });
      if (error) {
        failed++;
        return;
      }
      if (!ticket) return;
      let delivered = false;
      try {
        const response = await fetch(SEND_EMAIL_URL, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(30000),
          headers: {
            "Content-Type": "application/json",
            "x-roomia-mail": Deno.env.get("ROOMIA_NOTICE_TOKEN") || (await admin.rpc("roomia_mail_token",{flow:"notice"})).data || "",
          },
          body: JSON.stringify({ flow: "notice", to, subject, text }),
        });
        delivered = response.ok && (await response.json()).success === true;
      } catch {
        delivered = false;
      }
      const { data: recorded } = await admin.rpc("roomia_finish_notice", {
        ticket,
        delivered,
      });
      if (delivered && recorded) sent++;
      else failed++;
    }),
  );
  return json(failed ? 503 : 200, { sent, failed });
});
