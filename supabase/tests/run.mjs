import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const db = new PGlite();
const read = (p) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
const schema = read(process.argv[2] || "supabase/schema.sql")
  .split("-- 10. SECRETOS")[0]
  .replace(/^create extension .*$/gm, "");
const sql = read("supabase/migrations/202612130001_hotel_security.sql");
const init = `
create role authenticated;
create role anon;
create role service_role bypassrls;
create role supabase_auth_admin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('role',current_setting('role')) $$;
create table auth.users(id uuid,email text,raw_user_meta_data jsonb);
create schema vault;
create table vault.decrypted_secrets(id uuid,name text,decrypted_secret text);
create schema storage;
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
create table storage.buckets(id text primary key, name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
grant usage on schema storage,auth to authenticated;
grant all on storage.objects to authenticated;
create publication supabase_realtime;
`;
// Sin conexión de red. El argumento opcional es un esquema anterior a la migración.
for (const [name, code] of Object.entries({
  init,
  schema,
  sql,
  isolation: read("supabase/tests/isolation.sql"),
})) {
  try {
    await db.exec(code);
    console.log("OK", name);
  } catch (e) {
    console.error(name, e.message, e.where, e.detail);
    process.exitCode = 1;
    break;
  }
}
await db.close();
