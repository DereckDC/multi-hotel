// Run from project root with @electric-sql/pglite installed, entirely in memory.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = async (s) => (await db.query(s)).rows[0];
const as = (uid) => sql("select set_config('demo.uid','" + uid + "',false)");
try {
  await db.exec(`
create role anon; create role authenticated;
create schema auth;create schema roomia_private;create schema cron;
create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
create function auth.uid() returns text language sql as $$select current_setting('demo.uid')$$;
create function get_my_role() returns text language sql as $$select case when auth.uid() like 'c%' then 'cliente' else 'hotel_admin' end$$;
create function es_personal_del_hotel(text) returns bool language sql as $$select auth.uid()='owner'||$1$$;
create function hotel_admite_reservas(text) returns bool language sql as $$select true$$;
create table hotels(id text primary key,nombre text,estado text,contacto jsonb,owner_id text);
create table users(id text primary key,nombre text,apellido text,estado text);
create table property_details(hotel_id text,price numeric,listing_type text);
create table reservations(id text primary key,hotelid text, guestid text,roomid text,fechaentrada text,fechasalida text,estado text,total numeric,serviciosadicionales text[],reservation_type text,qrcode text,notes text,recepcionistaid text,subtotal numeric,impuestos numeric,noches int,authorized_cents bigint,created_at timestamptz,modificadopor text,mensajecambio text,fechacambio text,cambiadoporid text);
create table external_blocks(room_id text,hotel_id text,fecha_inicio text,fecha_fin text);
create table transactions(id text primary key,reservationid text,amount numeric,currency text,paymentmethod text,status text,reference text,fecha text);
create table rooms(id text,capacidad int,hotelid text,estado text,precio numeric,adicionar_iva bool);
create table payments(reservation_id text,status text,kind text,amount_cents int,hotel_id text,payer_id text,currency text,details jsonb,client_transaction_id text);
create table room_price_variations(room_id text,hotel_id text,is_weekend bool,fecha text,precio numeric,created_at timestamptz,id text);
insert into users select id,id,'Test','activo' from unnest(array['c1','c2','ownerA','ownerB'])id;
insert into hotels select id,id,'activo','{"tipoEstablecimiento":"casa","finalidad":"alquiler","detallesInmueble":{"precio":500,"capacidad":3,"garantiaMeses":2}}','owner'||id from unnest(array['A','B'])id;
insert into property_details values('A',500,'alquiler'),('B',500,'alquiler');
`);
  await db.exec(
    readFileSync(
      "supabase/migrations/202612200001_rental_requests.sql",
      "utf8",
    ),
  );
  await db.exec(`
CREATE OR REPLACE FUNCTION public.reservations_prevent_overlap()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_unit text;
  v_check_blocks boolean;
BEGIN
  IF NEW.estado IN ('cancelada', 'finalizada') THEN
    RETURN NEW;
  END IF;

  v_unit := COALESCE(NEW.roomid, 'full:' || NEW.hotelid);
  IF v_unit IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_unit, 0));

  IF EXISTS (
    SELECT 1 FROM public.reservations r
     WHERE COALESCE(r.roomid, 'full:' || r.hotelid) = v_unit
       AND r.id <> NEW.id
       AND r.estado NOT IN ('cancelada', 'finalizada')
       AND NEW.fechaentrada COLLATE "C" < r.fechasalida COLLATE "C"
       AND NEW.fechasalida COLLATE "C" > r.fechaentrada COLLATE "C"
  ) THEN
    RAISE EXCEPTION 'RESERVA_SOLAPADA: la habitación ya está reservada en esas fechas'
      USING ERRCODE = '23P01';
  END IF;

  v_check_blocks := TG_OP = 'INSERT'
    OR OLD.estado IN ('cancelada', 'finalizada')
    OR OLD.roomid IS DISTINCT FROM NEW.roomid
    OR OLD.hotelid IS DISTINCT FROM NEW.hotelid
    OR OLD.fechaentrada IS DISTINCT FROM NEW.fechaentrada
    OR OLD.fechasalida IS DISTINCT FROM NEW.fechasalida;

  IF v_check_blocks AND EXISTS (
    SELECT 1 FROM public.external_blocks b
     WHERE COALESCE(b.room_id, 'full:' || b.hotel_id) = v_unit
       AND NEW.fechaentrada COLLATE "C" < b.fecha_fin COLLATE "C"
       AND NEW.fechasalida COLLATE "C" > b.fecha_inicio COLLATE "C"
  ) THEN
    RAISE EXCEPTION 'RESERVA_BLOQUEADA: esas fechas están bloqueadas por un calendario externo'
      USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$function$
;
create trigger trg_reservas_quote before insert or update on reservations for each row execute function roomia_private.quote_booking();
create trigger trg_reservations_prevent_overlap before insert or update on reservations for each row execute function reservations_prevent_overlap();
create trigger payment_guard before insert or update on payments for each row execute function roomia_private.payment_guard();`);
  const request = async (day = "2096-01-31") =>
    (
      await sql(
        "select rental_action('request','A','" +
          day +
          '\',3,\'\',\'{"rent":500,"deposit":2,"minimum":3,"iva":true}\') id',
      )
    ).id;
  const act = (action, id) =>
    sql(
      "select rental_action('" + action + "','" + id + "',null,null,'abc123')",
    );
  await as("c1");
  const a = await request();
  await as("c2");
  const b = await request();
  assert.equal((await sql("select my_rentals() r")).r.length, 1);
  await as("ownerB");
  assert.equal((await sql("select my_rentals() r")).r.length, 0);
  await assert.rejects(act("approve", a), /Acción/);
  await as("ownerA");
  await act("approve", a);
  assert.deepEqual(
    await sql(
      "select total::int,fechasalida,rental_deposit::int from reservations",
    ),
    { total: 1575, fechasalida: "2096-04-30", rental_deposit: 1000 },
  );
  await assert.rejects(act("approve", b), /SOLAPADA/);
  await assert.rejects(
    sql(
      "insert into payments values('" +
        a +
        "','creado','reserva_abono',31500,'A','c1','USD')",
    ),
    /completo/,
  );
  await as("ownerB");
  await assert.rejects(act("paid", a));
  await as("ownerA");
  await act("paid", a);
  await assert.rejects(act("paid", a));
  assert.equal(
    (
      await sql(
        "select status from roomia_private.rental_requests where id='" +
          b +
          "'",
      )
    ).status,
    "rechazada",
  );
  await as("c1");
  const c = await request("2097-05-01");
  await as("ownerA");
  await act("approve", c);
  await db.exec(
    "update roomia_private.rental_requests set expires=now()-interval '1 minute' where id='" +
      c +
      "';select roomia_private.expire_rentals()",
  );
  assert.equal(
    (await sql("select estado from reservations where id='" + c + "'")).estado,
    "cancelada",
  );
  await db.exec(`update hotels set contacto=jsonb_set(contacto,'{detallesInmueble,modalidad}','"noche"')||'{"serviciosExtra":[{"nombre":"Taxi","precio":10,"estado":"activo"}]}' where id='B';
insert into reservations(id,hotelid,guestid,fechaentrada,fechasalida,estado,serviciosadicionales) values('night','B','c1','2096-01-01','2096-01-03','pendiente',array['Taxi (1 pers - $1.00)']);`);
  assert.equal(
    (await sql("select total::float from reservations where id='night'")).total,
    1161.5,
  );
  await as("c2");
  const d = await request("2098-01-31");
  await as("ownerA");
  await act("approve", d);
  await db.exec(
    "insert into payments values('" +
      d +
      "','procesando','reserva_total',157500,'A','c2','USD');update reservations set estado='confirmada' where id='" +
      d +
      "';update payments set status='aprobado' where reservation_id='" +
      d +
      "'",
  );
  assert.equal(
    (
      await sql(
        "select status from roomia_private.rental_requests where id='" +
          d +
          "'",
      )
    ).status,
    "pagada",
  );
  await as("c1");
  await assert.rejects(
    sql("update reservations set estado='cancelada' where id='" + d + "'"),
    /acuerdo/,
  );
  await assert.rejects(
    sql(
      "insert into reservations(id,hotelid,guestid,fechaentrada,fechasalida,estado) values('fake','A','c1','2099-01-01','2099-05-01','pendiente')",
    ),
    /aprobación/,
  );
  console.log(
    "OK: isolation, approval, overlap, month end, guarantee, partial payment denied, verified payment, expiration and nightly extras",
  );
} catch (e) {
  console.error(e.message, e.where, e.position, e.internalQuery);
  process.exitCode = 1;
} finally {
  await db.close();
}
