import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import seo from "../api/seo.ts";
import handler from "../api/send-email.ts";
import { checkConfirmation } from "../supabase/functions/payphone/paymentRules.ts";
import { readFileSync } from "node:fs";

test("Payphone simulado vincula la respuesta a la orden autorizada", () => {
  const order = {
    clientTransactionId: "test",
    transactionId: "123",
    amountCents: 28750,
  };
  const paid = {
    clientTransactionId: "test",
    transactionId: "123",
    amount: 28750,
    currency: "USD",
    statusCode: 3,
    transactionStatus: "Approved",
  };
  assert.equal(checkConfirmation(order, paid), "aprobado");
  for (const change of [
    { currency: "EUR" },
    { amount: 1 },
    { transactionId: "456" },
    { clientTransactionId: "otro" },
    { transactionStatus: "" },
  ]) {
    assert.notEqual(
      checkConfirmation(order, { ...paid, ...change }),
      "aprobado",
    );
  }
});

test("correo autenticado, destinatario y contenido del servidor, TLS y errores SMTP", async (t) => {
  const previous = { ...process.env };
  t.after(() => {
    process.env = previous;
  });
  Object.assign(process.env, {
    SMTP_USER: "test@example.invalid",
    SMTP_PASS: "synthetic",
    SMTP_PORT: "587",
    SMTP_HOST: "smtp.example.invalid",
    ROOMIA_NOTICE_TOKEN: "n".repeat(36),
    ROOMIA_PAYMENT_TOKEN: "p".repeat(36),
  });
  const out: any[] = [];
  let options: any;
  t.mock.method(nodemailer, "createTransport", (config: any) => {
    options = config;
    return {
      sendMail: async (mail: any) => {
        out.push(mail);
        return { accepted: [mail.to], messageId: "test" };
      },
    };
  });
  t.mock.method(globalThis, "fetch", async (url: string, init: any) => {
    if (url.endsWith("/sri_validar_token_correo"))
      return Response.json(JSON.parse(init.body).p_token === "s".repeat(36));
    assert.ok(url.endsWith("/roomia_mail_request"));
    const { target } = JSON.parse(init.body);
    return Response.json(
      target === "rate"
        ? { limited: true }
        : target === "a"
          ? {
              to: "guest@example.invalid",
              state: "pendiente",
              total: 287.5,
              arrival: "2030-01-01",
              departure: "2030-01-03",
            }
          : null,
    );
  });
  async function post(body: any, headers: any = {}) {
    let status = 0;
    const res = {
      setHeader() {},
      status(code: number) {
        status = code;
        return this;
      },
      json() {},
    };
    await handler({ method: "POST", body, headers } as any, res as any);
    return status;
  }
  const auth = { authorization: "Bearer synthetic" };
  const payload = { to: "test@example.invalid", subject: "test", text: "test" };
  assert.equal(await post(payload), 403);
  assert.equal(await post({ flow: "booking", target: "b" }, auth), 403);
  assert.equal(
    await post({ flow: "booking", target: "a", ...payload }, auth),
    403,
  );
  assert.equal(await post({ flow: "welcome", target: "rate" }, auth), 429);
  assert.equal(out.length, 0);
  assert.equal(await post({ flow: "booking", target: "a" }, auth), 200);
  assert.equal(out[0].to, "guest@example.invalid");
  assert.match(out[0].text, /287\.50/);
  assert.ok(
    options.requireTLS && options.tls.rejectUnauthorized && !options.secure,
  );
  process.env.SMTP_PORT = "465";
  const notice = { "x-roomia-mail": process.env.ROOMIA_NOTICE_TOKEN };
  assert.equal(await post({ ...payload, flow: "payment" }, notice), 403);
  assert.equal(await post({ ...payload, flow: "notice" }, notice), 200);
  assert.ok(options.secure && options.tls.rejectUnauthorized);
  const invoice = {
    ...payload,
    attachments: [
      {
        filename: "test.xml",
        content: Buffer.from("<xml/>").toString("base64"),
      },
    ],
  };
  assert.equal(await post(invoice, notice), 403);
  assert.equal(await post(invoice, { "x-roomia-token": "s".repeat(36) }), 200);
  delete process.env.SMTP_PASS;
  assert.equal(await post({ ...payload, flow: "notice" }, notice), 503);
  assert.equal(out.length, 3);
});

test("Vercel limita marcos y conserva HSTS", () => {
  const rules = JSON.parse(readFileSync("vercel.json", "utf8")).headers[0];
  assert.equal(rules.source, "/(.*)");
  const headers = new Map(rules.headers.map((h: any) => [h.key, h.value]));
  assert.match(
    String(headers.get("Content-Security-Policy")),
    /frame-ancestors 'none'/,
  );
  assert.match(String(headers.get("Strict-Transport-Security")), /max-age=\d+/);
});

test("el origen de la plantilla SEO es fijo", async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: any) => {
    urls.push(url);
    if (url.endsWith("/index.html")) {
      assert.equal(options.redirect, "error");
      return new Response("<html><head></head><body></body></html>");
    }
    return Response.json([]);
  });
  const res = {
    setHeader() {},
    status() {
      return this;
    },
    send() {},
  };
  await seo(
    {
      headers: {
        host: "synthetic.invalid",
        "x-forwarded-host": "synthetic.invalid",
      },
      query: {},
    } as any,
    res as any,
  );
  assert.equal(urls[0], "https://www.roomiapms.site/index.html");
  assert.ok(!urls.some((url) => url.includes("synthetic.invalid")));
});
