import type { VercelRequest, VercelResponse } from '@vercel/node';
import nodemailer from 'nodemailer';

import { timingSafeEqual } from 'node:crypto';

// Las funciones Edge autentican sus propios flujos con secretos distintos.
// Ninguno de ellos permite adjuntos ni reemplaza al token de Vault del SRI.
async function trusted(flow: unknown, header: unknown) {
  const key = flow === 'notice' ? process.env.ROOMIA_NOTICE_TOKEN :
    flow === 'payment' ? process.env.ROOMIA_PAYMENT_TOKEN : undefined;
  if (typeof header !== 'string' || (flow !== 'payment' && flow !== 'notice')) return false;
  if (!key) {
    if (!/^[a-f0-9]{64}$/.test(header)) return false;
    const response = await fetch(MAIL_DB + '/rest/v1/rpc/roomia_check_mail_token', {
      method:'POST', redirect:'error', headers:{apikey:DEFAULT_ANON_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({flow,candidate:header})
    });
    return response.ok && (await response.json())===true;
  }
  if (key.length < 32) return false;
  const value = Buffer.from(header);
  return value.length === Buffer.byteLength(key) && timingSafeEqual(value, Buffer.from(key));
}

async function userMail(req: VercelRequest) {
  const {flow,target} = req.body || {};
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ') || !['welcome','booking','password'].includes(flow)
      || typeof target !== 'string' || !target || target.length > 128
      || Object.keys(req.body).some(k => !['flow','target'].includes(k))) return null;
  const response = await fetch(MAIL_DB+'/rest/v1/rpc/roomia_mail_request',{
    method:'POST', redirect:'error', headers:{authorization, apikey: DEFAULT_ANON_KEY,
      'Content-Type':'application/json'}, body:JSON.stringify({flow,target})
  });
  if (!response.ok) return null;
  const row = await response.json();
  if (!row || row.limited) return row;
  if(flow==='booking'&&row.monthly)return {to:row.to,subject:'Roomia PMS · Estado de tu arriendo',
    text:'Arriendo '+(row.state==='pendiente'?'aprobado, pendiente de pago':row.state)+'. Inicio '+row.arrival+'. Fin '+row.departure+'. Primer mes y garantía reembolsable USD '+Number(row.total).toFixed(2)+(row.state==='pendiente'?'. Tienes 24 horas desde la aprobación para pagar por Payphone o en recepción. Consulta el vencimiento en Mis reservas.':'. Consulta los detalles en Mis reservas.')};
  if (flow==='booking') return {to:row.to,subject:'Roomia PMS · Estado de tu reserva',
    text:'Reserva '+row.state+' del '+row.arrival+' al '+row.departure+'. Total USD '+Number(row.total).toFixed(2)+'. Consulta los detalles en Mis reservas.'};
  return flow==='welcome'
    ? {to:row.to,subject:'Bienvenida a Roomia PMS',text:'Tu cuenta está lista. Ingresa en https://www.roomiapms.site para gestionar tus reservas.'}
    : {to:row.to,subject:'Roomia PMS · Seguridad de tu cuenta',text:'Se solicitó un cambio de contraseña. Si no lo reconoces, recupera el acceso desde Roomia PMS.'};
}
const EMAIL_REGEX = /^[^\s@<>,;:"'()\[\]\\]+@[^\s@<>,;:"'()\[\]\\]+\.[^\s@<>,;:"'()\[\]\\]{2,}$/;
const MAX_SUBJECT_LENGTH = 250;
const MAX_TEXT_LENGTH = 20_000;
const MAX_HTML_LENGTH = 500_000;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type EmailValidation =
  | { ok: true; to: string; subject: string; text?: string; html?: string }
  | { ok: false; error: string };

function validateEmailRequest(body: any): EmailValidation {
  const { to, subject, html, text } = body || {};

  if (typeof to !== 'string' || !to.trim() || !subject) {
    return { ok: false, error: 'Faltan datos obligatorios (destinatario to, asunto subject).' };
  }
  const recipient = to.trim();
  if (recipient.length > 254 || !EMAIL_REGEX.test(recipient)) {
    return { ok: false, error: 'El destinatario no es una dirección de correo válida.' };
  }
  if (typeof subject !== 'string') {
    return { ok: false, error: 'El asunto del correo no es válido.' };
  }
  if (text !== undefined && text !== null && typeof text !== 'string') {
    return { ok: false, error: 'El cuerpo de texto del correo no es válido.' };
  }
  if (html !== undefined && html !== null && typeof html !== 'string') {
    return { ok: false, error: 'El cuerpo HTML del correo no es válido.' };
  }
  if ((text || '').length > MAX_TEXT_LENGTH || (html || '').length > MAX_HTML_LENGTH) {
    return { ok: false, error: 'El contenido del correo excede el tamaño permitido.' };
  }

  return {
    ok: true,
    to: recipient,
    subject: subject.replace(/[\r\n]+/g, ' ').trim().slice(0, MAX_SUBJECT_LENGTH),
    text: text || undefined,
    html: html || undefined
  };
}

// Límite por IP en memoria. En serverless cada instancia lleva su propio contador,
// así que es una protección parcial: frena el abuso simple desde una sola máquina.
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const rateLimitHits = new Map<string, { count: number; resetTime: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (rateLimitHits.size > 5000) {
    for (const [key, record] of rateLimitHits) {
      if (now > record.resetTime) rateLimitHits.delete(key);
    }
  }
  const record = rateLimitHits.get(ip);
  if (!record || now > record.resetTime) {
    rateLimitHits.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (record.count >= RATE_LIMIT_MAX) return true;
  record.count += 1;
  return false;
}

// -----------------------------------------------------------------------------
// Adjuntos (factura electrónica: XML autorizado y RIDE en PDF). Solo se aceptan si la
// llamada viene de la función del servidor sri (cabecera x-roomia-token): así el endpoint
// sin sesión no sirve para repartir archivos.
// Copiado igual en emailGuard.ts (servidor Express).
// -----------------------------------------------------------------------------
const MAX_ATTACHMENTS = 3;
const MAX_ATTACHMENTS_BYTES = 2_000_000;
const ATTACHMENT_FILENAME = /^[\w .()-]{1,120}\.(xml|pdf)$/i;

interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: 'application/xml' | 'application/pdf';
}

function validateAttachments(raw: unknown): { ok: true; attachments: EmailAttachment[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, attachments: [] };
  if (!Array.isArray(raw) || raw.length > MAX_ATTACHMENTS) {
    return { ok: false, error: `Se permiten hasta ${MAX_ATTACHMENTS} archivos adjuntos.` };
  }
  const attachments: EmailAttachment[] = [];
  let total = 0;
  for (const item of raw) {
    const filename = typeof item?.filename === 'string' ? item.filename.trim() : '';
    const content = typeof item?.content === 'string' ? item.content.replace(/^data:[^,]*,/, '').replace(/\s+/g, '') : '';
    const ext = ATTACHMENT_FILENAME.exec(filename)?.[1]?.toLowerCase();
    if (!ext || !content || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) {
      return { ok: false, error: 'Solo se pueden adjuntar archivos XML o PDF.' };
    }
    const buffer = Buffer.from(content, 'base64');
    total += buffer.length;
    if (total > MAX_ATTACHMENTS_BYTES) return { ok: false, error: 'Los archivos adjuntos son demasiado grandes.' };
    const head = buffer.subarray(0, 5).toString('latin1');
    if (ext === 'pdf' ? head !== '%PDF-' : !head.trimStart().startsWith('<')) {
      return { ok: false, error: 'El contenido del adjunto no corresponde a su tipo.' };
    }
    attachments.push({ filename, content: buffer, contentType: ext === 'pdf' ? 'application/pdf' : 'application/xml' });
  }
  return { ok: true, attachments };
}

/**
 * ¿La llamada con adjuntos viene de la función del servidor `sri`? Trae en la cabecera
 * x-roomia-token un token guardado en Supabase Vault; se comprueba con la función
 * sri_validar_token_correo (solo responde verdadero o falso).
 */
async function isSriEmailToken(token: string | string[] | undefined, supabaseUrls: string[], anonKeys: string[]): Promise<boolean> {
  const value = (Array.isArray(token) ? token[0] : token || '').trim();
  if (value.length < 32) return false;
  const bases = [...new Set(supabaseUrls.map(u => u.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')).filter(Boolean))];
  // Se prueba cada proyecto y clave pública: las claves nuevas (sb_publishable_…) no son JWT y solo van en apikey
  for (const base of bases) for (const key of [...new Set(anonKeys.filter(Boolean))]) {
    try {
      const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
      if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
      const res = await fetch(`${base}/rest/v1/rpc/sri_validar_token_correo`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ p_token: value })
      });
      if (res.ok) return (await res.json()) === true;
      console.error('send-email: validación del token SRI respondió', res.status);
    } catch (error: any) {
      console.error('send-email: no se pudo validar el token SRI', error?.message);
    }
  }
  return false;
}

// Valores públicos del proyecto (los mismos que usa la app en el navegador)
const SUPABASE_URL = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || 'https://fyreapnukipdvcebvokj.supabase.co').trim().replace(/^["']|["']$/g, '');
/** Clave pública (anon) del proyecto: respaldo si la variable de entorno tiene otro formato */
const DEFAULT_ANON_KEY = 'sb_publishable_nDIZb-qZanHYtso_rAbd8Q_VIfMlFGW';
const clean = (v: string | undefined) => (v || '').trim().replace(/^["']|["']$/g, '');
const SUPABASE_ANON_KEYS = [DEFAULT_ANON_KEY, clean(process.env.VITE_SUPABASE_ANON_KEY), clean(process.env.SUPABASE_ANON_KEY)];
/**
 * El token de las facturas vive en el proyecto de Roomia: se valida primero ahí. (En Vercel,
 * VITE_SUPABASE_URL apunta a otro proyecto; la app del navegador usa supabase-env.js.)
 */
const MAIL_DB = 'https://fyreapnukipdvcebvokj.supabase.co';
const SUPABASE_URLS = [MAIL_DB];

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS Headers for WebViews, APKs, and cross-origin clients
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, X-Roomia-Token'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido. Utiliza POST.' });
  }

  try {
    const forwardedFor = process.env.VERCEL ? req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] : undefined;
    const clientIp = (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor || '')
      .split(',')[0]
      .trim() || req.socket?.remoteAddress || 'unknown';

    if (isRateLimited(clientIp)) {
      console.warn(`[SECURITY WARN VERCEL] Límite de envío de correo alcanzado para IP: ${clientIp}`);
      return res.status(429).json({
        error: 'Límite de solicitudes de correo alcanzado. Inténtalo de nuevo en unos minutos.'
      });
    }

    const attached = validateAttachments(req.body?.attachments);
    if (attached.ok === false) return res.status(400).json({ error: attached.error });
    const attachments = attached.attachments;
    const internal = attachments.length
      ? await isSriEmailToken(req.headers['x-roomia-token'], SUPABASE_URLS, SUPABASE_ANON_KEYS)
      : await trusted(req.body?.flow, req.headers['x-roomia-mail']);
    if (attachments.length && !internal) return res.status(403).json({error:'Solo SRI puede adjuntar comprobantes.'});
    const payload = internal ? req.body : await userMail(req);
    if (!payload) return res.status(403).json({error:'Envío no autorizado.'});
    if (payload.limited) return res.status(429).json({error:'Límite de envíos alcanzado.'});
    const validated = validateEmailRequest(payload);
    if (validated.ok === false) return res.status(400).json({error:validated.error});
    const {to,subject,html,text} = validated;
    const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
    const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);
    const smtpUser = process.env.SMTP_USER || '';
    const smtpPass = process.env.SMTP_PASS || '';
    const smtpFrom = process.env.SMTP_FROM || `Roomia PMS <${smtpUser || 'noreply@roomia.com'}>`;

    // Graceful notice if SMTP credentials are missing in Vercel environment variables
    if (!smtpUser || !smtpPass || ![465,587].includes(smtpPort)) {
      return res.status(503).json({success:false,error:'SMTP no disponible.'});
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass
      },
      requireTLS: smtpPort === 587,
      tls: {rejectUnauthorized:true, minVersion:'TLSv1.2', servername:smtpHost}
    });

    const mailOptions = {
      from: smtpFrom,
      to,
      subject,
      text,
      html: html || (text ? `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px; color: #1e293b;">
          <h2 style="color: #0f172a; margin-bottom: 16px; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px;">Roomia PMS</h2>
          <div style="line-height: 1.6; white-space: pre-wrap;">${escapeHtml(text)}</div>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="font-size: 12px; color: #64748b;">Este correo fue generado automáticamente por Roomia PMS.</p>
        </div>
      ` : undefined),
      attachments: attachments.length ? attachments : undefined
    };

    const info = await transporter.sendMail(mailOptions);
    if (!info.accepted?.length) return res.status(502).json({success:false});

    return res.status(200).json({
      success: true,
      messageId: info.messageId,
      message: 'Correo despachado con éxito vía SMTP.'
    });

  } catch (error: any) {
    console.error('[SMTP VERCEL ERROR]',error?.code || 'DELIVERY_FAILURE');
    return res.status(500).json({
      success: false,
      error: 'No pudimos enviar el correo. Inténtalo de nuevo más tarde.'
    });
  }
}
