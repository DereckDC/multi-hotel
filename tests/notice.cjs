const fs = require("node:fs"),
  path = require("node:path"),
  ts = require(path.resolve("node_modules/typescript")),
  assert = require("node:assert/strict");
const code = {};
for (const name of ["payphone", "import-image", "notify-reservation"]) {
  const file = "supabase/functions/" + name + "/index.ts";
  const res = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
    reportDiagnostics: true,
  });
  assert.equal(res.diagnostics.length, 0);
  code[name] = res.outputText;
  console.log("Transpilado", name);
}
const rows = {
  reservations: {
    id: "a",
    hotelid: "A",
    guestid: "guest",
    estado: "pendiente",
    fechaentrada: "2030-01-01",
    fechasalida: "2030-01-03",
    total: 287.5,
    created_at: new Date().toISOString(),
  },
  users: { rol: "cliente", hotelid: null },
  hotels: { owner_id: "owner", contacto: { email: "a@example.invalid" } },
  hotel_owners: { email: "a@example.invalid" },
};
let handler,
  attempts = 0,
  sent = false,
  uid = "guest";
const db = {
  auth: { getUser: async () => ({ data: { user: { id: uid } } }) },
  from: (t) => ({
    select() {
      return this;
    },
    eq() {
      return this;
    },
    single() {
      return { data: rows[t] };
    },
    maybeSingle() {
      return this.single();
    },
    then(resolve) {
      resolve({ data: [] });
    },
  }),
  rpc: async (name, body) => {
    if (name === "roomia_claim_notice") return { data: sent ? null : "ticket" };
    assert.equal(name, "roomia_finish_notice");
    sent = body.delivered;
    return { data: true };
  },
};
const requests = [];
new Function("exports", "require", "Deno", "fetch", code["notify-reservation"])(
  {},
  () => ({ createClient: () => db }),
  { env: { get: () => "synthetic" }, serve: (h) => (handler = h) },
  async (url, init) => {
    requests.push(JSON.parse(init.body));
    attempts++;
    return Response.json(
      { success: attempts === 2 },
      { status: attempts === 1 ? 503 : 200 },
    );
  },
);
const post = () =>
  handler(
    new Request("https://example.invalid", {
      method: "POST",
      headers: { authorization: "Bearer fake" },
      body: JSON.stringify({
        reservationId: "a",
        to: "bad@example.invalid",
        text: "CUSTOM",
        subject: "CUSTOM",
        html: "CUSTOM",
      }),
    }),
  );
(async () => {
  uid = "other";
  assert.equal((await post()).status, 403);
  uid = "guest";
  assert.equal((await post()).status, 503);
  assert.equal(sent, false);
  assert.equal((await post()).status, 200);
  assert.equal(sent, true);
  assert.equal((await post()).status, 200);
  assert.equal(attempts, 2);
  assert.equal(requests[0].to, "a@example.invalid");
  assert.ok(!JSON.stringify(requests).includes("CUSTOM"));
  console.log(
    "OK aviso simulado: permisos, plantilla, destinatario, error, reintento, deduplicación",
  );
})();
