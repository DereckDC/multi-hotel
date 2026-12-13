-- Base efímera exclusivamente. Todas las filas y roles de prueba se revierten.
begin;
insert into public.users(id,nombre,apellido,email,rol) select
 '00000000-0000-4000-8000-00000000000'||i,'Prueba','Sintética','test'||i||'@example.invalid',
 case when i<3 then 'hotel_admin' when i=5 then 'recepcionista' else 'cliente' end from generate_series(1,5)i;
insert into public.hotels(id,nombre,owner_id) values
 ('A','Hotel A','00000000-0000-4000-8000-000000000001'),('B','Hotel B','00000000-0000-4000-8000-000000000002');
update public.users set hotelid='A' where rol='recepcionista';
insert into public.hotel_owners(hotel_id,email) values ('A','a@example.invalid'),('B','b@example.invalid');
insert into public.rooms(id,hotelid,numero,nombre,precio,capacidad) values ('ra','A','1','A',100,2),('rb','B','1','B',200,2);
insert into public.room_price_variations(id,room_id,hotel_id,fecha,precio) values('var','ra','A','2030-01-01',120);
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
insert into public.reservations(id,hotelid,roomid,guestid,fechaentrada,fechasalida,noches,total,serviciosadicionales)
values('a','A','ra',auth.uid()::text,'2030-01-01','2030-01-03',1,1,array['Desayuno Premium Orgánico (2 pers - $1)']);
insert into public.messages(id,hotelid,text) values('ma','A','Hola');
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000004';
insert into public.reservations(id,hotelid,roomid,guestid,fechaentrada,fechasalida,total)
values('b','B','rb',auth.uid()::text,'2030-01-01','2030-01-03',1);
insert into public.messages(id,hotelid,text) values('mb','B','Hola');
reset role;
create function pg_temp.verify(ok boolean, label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'Falló %',label; end if; end $$;
create function pg_temp.denied(command text) returns void language plpgsql as $$
declare n int;
begin
 execute command;
 get diagnostics n=row_count;
 if n>0 then raise exception 'Acceso indebido: %',command; end if;
exception when insufficient_privilege then return;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
update public.hotels set contacto='{"propietario":{"telefono":"123","documento":"TEST","email":"test@example.invalid"}}' where id='A';
select pg_temp.verify(not exists(select from hotels where contacto->'propietario' ?| array['telefono','email','documento']),'catálogo');
select pg_temp.verify(exists(select from hotel_owners where telefono='123' and documento='TEST'),'propietario privado');
do $$
begin
 begin
   update reservations set hotelid='B',roomid='rb' where id='a';
   raise exception 'se permitió mover la reserva';
 exception when raise_exception then if sqlerrm<>'Reserva no transferible' then raise; end if;
 end;
 begin
   insert into messages(id,hotelid,channel,recipientid,text) values ('invalid','A','guest','00000000-0000-4000-8000-000000000004','Prueba');
   raise exception 'se permitió un destinatario externo';
 exception when raise_exception then if sqlerrm<>'Destinatario no vinculado' then raise; end if;
 end;
end $$;
select pg_temp.verify((select count(*)=1 and min(id)='a' from reservations),'hotel A');
select pg_temp.verify((select total=287.50 and noches=2 and authorized_cents=28750 from reservations where id='a'),'tarifa y extras');
select pg_temp.verify((select count(*)=1 from hotel_owners),'propietario A');
update hotel_owners set telefono='123' where hotel_id='A';
select pg_temp.denied($q$update hotel_owners set telefono='444' where hotel_id='B'$q$);
select pg_temp.denied($q$delete from hotel_owners where hotel_id='B'$q$);
select pg_temp.denied($q$update reservations set estado='confirmada' where id='b'$q$);
select pg_temp.denied($q$delete from reservations where id='b'$q$);
select pg_temp.denied($q$insert into reservations(id,hotelid,roomid,guestid,fechaentrada,fechasalida,total)
 values('c','B','rb','00000000-0000-4000-8000-000000000004','2030-02-01','2030-02-02',1)$q$);
select pg_temp.verify((select count(*)=1 from users where rol='cliente'),'huésped vinculado');
select pg_temp.denied('delete from users');
select pg_temp.denied($q$update users set telefono='1' where rol='cliente'$q$);
insert into transactions(id,reservationid,amount,paymentmethod,reference,fecha) values('t','a',10,'efectivo','test','2030-01-01');
select pg_temp.denied($q$update transactions set reservationid='b' where id='t'$q$);
select pg_temp.verify((select count(*)=1 from messages),'chat A');
insert into messages(id,hotelid,channel,recipientid,text,senderrole) values('reply','A','guest','00000000-0000-4000-8000-000000000003','Respuesta','cliente');
insert into messages(id,hotelid,channel,text) values ('team','A','internal','Equipo');
select pg_temp.denied($q$insert into logs(id) values('inventado')$q$);
select pg_temp.verify(exists(select from logs where actor_id=auth.uid()::text and role='hotel_admin' and hotelid='A') and not exists(select from logs where hotelid='B'),'actor y ámbito');
insert into storage.objects values('establecimientos','hotels/A/file.jpg'),('establecimientos','rooms/ra/file.png');
select pg_temp.denied($q$insert into storage.objects values('establecimientos','rooms/rb/file.jpg')$q$);
select pg_temp.denied($q$update storage.objects set name='hotels/B/file.jpg'$q$);
select pg_temp.verify(roomia_mail_request('booking','b') is null,'correo ajeno');
select pg_temp.verify(roomia_mail_request('booking','a')->>'to'='test3@example.invalid','correo legítimo');
do $$ begin
 for i in 2..10 loop perform roomia_mail_request('booking','a'); end loop;
 perform pg_temp.verify(roomia_mail_request('booking','a')->>'limited'='true','cupo');
end $$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
select pg_temp.verify((select count(*)=0 from transactions),'transacciones B');
select pg_temp.denied('delete from transactions');
select pg_temp.denied('delete from storage.objects');
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000005';
insert into users(id,nombre,apellido,email,hotelid) values('usr-test','Ejemplo','Recepción','desk@example.invalid','A');
insert into reservations(id,hotelid,roomid,guestid,fechaentrada,fechasalida,total) values ('walk','A','ra','usr-test','2030-01-04','2030-01-05',0);
update reservations set estado='confirmada' where id='walk';
select pg_temp.verify((select estado='confirmada' and total=115 from reservations where id='walk'),'registro en recepción');
select pg_temp.verify((select count(*)=0 from hotel_owners) and (select count(*)=0 from logs),'recepción sin privados');
select pg_temp.verify((select count(*)=2 from reservations),'recepción A');
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
select pg_temp.verify((select count(*)=1 from users) and (select count(*)=1 from transactions),'perfil y pago propios');
select pg_temp.verify((select count(*)=2 from messages) and (select senderrole='hotel_admin' from messages where id='reply'),'participantes');
select pg_temp.denied($q$update messages set text='otro' where id='reply'$q$);
update messages set read=true where id='reply';
select pg_temp.verify((select read from messages where id='reply'),'lectura');
select pg_temp.denied($q$update messages set read=true where id='ma'$q$);
update reservations set total=1,authorized_cents=1,noches=1 where id='a';
select pg_temp.verify((select authorized_cents=28750 and total=287.5 and noches=2 from reservations where id='a'),'total protegido');
select pg_temp.denied($q$select roomia_claim_notice('a','a@example.invalid')$q$);
reset role;
do $$
declare ticket uuid;
begin
 ticket:=roomia_claim_notice('a','a@example.invalid');
 perform pg_temp.verify(ticket is not null and roomia_claim_notice('a','a@example.invalid') is null,'exclusión');
 perform roomia_finish_notice(ticket,false);
 update roomia_private.notices set retry_after=now() where lease is null and booking='a';
 ticket:=roomia_claim_notice('a','a@example.invalid');
 perform pg_temp.verify(ticket is not null,'reintento');
 perform roomia_finish_notice(ticket,true);
 perform pg_temp.verify(roomia_claim_notice('a','a@example.invalid') is null,'sin duplicados');
end $$;
set local request.jwt.claim.sub='';
set local role service_role;
insert into payments(kind,reservation_id,hotel_id,payer_id,amount_cents,amount_without_tax,client_transaction_id)
 values('reserva_total','a','A','00000000-0000-4000-8000-000000000003',28750,28750,'synthetic');
update payments set status='procesando' where client_transaction_id='synthetic';
select aplicar_pago_reserva(id,'123','Simulada','0000','TEST') from payments where client_transaction_id='synthetic';
reset role;
select pg_temp.verify((select estado='confirmada' from reservations where id='a'),'cobro simulado');
rollback;
