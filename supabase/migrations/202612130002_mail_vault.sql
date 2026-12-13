-- Credenciales generadas en Vault. No se incluyen secretos en el código ni en el historial SQL.
do $$
declare k text;
begin
 foreach k in array array['roomia_notice_v1','roomia_payment_v1'] loop
   if not exists(select from vault.secrets where name=k) then
     perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),k,'Roomia · entrega de correo');
   end if;
 end loop;
end $$;

create or replace function public.roomia_mail_token(flow text)
returns text language sql stable security definer set search_path='' as $$
 select decrypted_secret from vault.decrypted_secrets
 where name=case flow when 'payment' then 'roomia_payment_v1' when 'notice' then 'roomia_notice_v1' end
$$;
revoke all on function public.roomia_mail_token(text) from public,anon,authenticated;
grant execute on function public.roomia_mail_token(text) to service_role;

create or replace function public.roomia_check_mail_token(flow text, candidate text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(length(candidate)=64 and candidate=public.roomia_mail_token(flow),false)
$$;
revoke all on function public.roomia_check_mail_token(text,text) from public;
grant execute on function public.roomia_check_mail_token(text,text) to anon,authenticated;
