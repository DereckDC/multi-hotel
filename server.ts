import express from "express";
import path from "path";
import { createServer as createHttpServer } from "http";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import sendEmail from './api/send-email';

dotenv.config();

async function startServer() {
  const app = express();
  const httpServer = createHttpServer(app);
  const PORT = 3000;
  // Security Headers Middleware (CSP, HSTS, COOP, XFO, Trusted-Types, etc.)
  app.use((req, res, next) => {
    const host = req.headers.host || "";
    const isCustomProdDomain = host.includes("roomiapms.site");

    // Strict-Transport-Security (HSTS) with includeSubDomains and preload
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");

    // Prevent MIME-sniffing
    res.setHeader("X-Content-Type-Options", "nosniff");

    // Referrer policy
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    // Permissions Policy for hardware security
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(self)");

    // Frame ancestors: allow 'self' on production domain, plus AI Studio and Cloud Run preview hosts in development/preview
    const frameAncestors = isCustomProdDomain 
      ? "'self'" 
      : "'self' https://*.google.com https://*.run.app https://aistudio.google.com";

    if (isCustomProdDomain) {
      // In standalone production domain (audited by Lighthouse):
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    }

    // Content-Security-Policy (CSP) in enforcing mode
    // Cajita de Pagos de Payphone (página /pago/...): script, estilos, imágenes y marcos de sus dominios
    const payphone = "https://*.payphonetodoesposible.com https://*.payphone.app";
    const cspDirectives = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://cdn.jsdelivr.net ${payphone}`,
      `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com ${payphone}`,
      `img-src 'self' data: blob: https://*.supabase.co https://images.unsplash.com https://maps.googleapis.com https://maps.gstatic.com https://lh3.googleusercontent.com https://www.roomiapms.site ${payphone}`,
      `font-src 'self' https://fonts.gstatic.com data: ${payphone}`,
      "connect-src 'self' https: wss: ws: http:",
      `frame-src 'self' https://maps.google.com https://www.google.com https://*.google.com https://ppls.me ${payphone}`,
      "child-src 'self' https://maps.google.com https://www.google.com",
      "media-src 'self' data: blob: https:",
      "object-src 'none'",
      "base-uri 'self'",
      `form-action 'self' ${payphone}`,
      `frame-ancestors ${frameAncestors}`,
      isCustomProdDomain ? "require-trusted-types-for 'script'" : "",
      isCustomProdDomain ? "trusted-types default dompurify 'allow-duplicates'" : ""
    ].filter(Boolean).join("; ");

    res.setHeader("Content-Security-Policy", cspDirectives);

    next();
  });

  // Use JSON middleware to parse requests.
  // 1mb: margen para los correos HTML de reserva (el límite por defecto es 100kb).
  app.use(express.json({ limit: "1mb" }));

  // Static endpoints for SEO, Crawlers, and AI Agents to avoid SPA fallback HTML
  const publicDir = path.join(process.cwd(), "public");
  app.use(express.static(publicDir));

  app.get("/robots.txt", (req, res) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=86400");
    const filePath = path.join(publicDir, "robots.txt");
    return res.sendFile(filePath);
  });

  app.get("/llms.txt", (req, res) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=86400");
    const filePath = path.join(publicDir, "llms.txt");
    return res.sendFile(filePath);
  });

  app.get("/ai-catalog.json", (req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    const filePath = path.join(publicDir, "ai-catalog.json");
    return res.sendFile(filePath);
  });

  app.get("/sitemap.xml", (req, res) => {
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=86400");
    const filePath = path.join(publicDir, "sitemap.xml");
    return res.sendFile(filePath);
  });

  // Dynamic Supabase Configuration endpoint to bypass static bundler caching and ensure the frontend always uses the current database configuration from host environment variables.
  app.get("/supabase-env.js", (req, res) => {
    res.setHeader("Content-Type", "application/javascript");
    
    const cleanValue = (val: string) => {
      if (!val) return "";
      let s = val.trim();
      if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
        s = s.slice(1, -1).trim();
      }
      if (s === 'undefined' || s === 'null' || s === '' || s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null') {
        return "";
      }
      return s;
    };

    // Read credentials strictly from host process environment variables loaded via .env
    const supabaseUrl = cleanValue(process.env.VITE_SUPABASE_URL || "");
    const supabaseKey = (process.env.VITE_SUPABASE_ANON_KEY || "").trim().replace(/^["']|["']$/g, "");

    const config = {
      VITE_SUPABASE_URL: supabaseUrl,
      VITE_SUPABASE_ANON_KEY: supabaseKey
    };
    res.send(`window.__SUPABASE_ENV__ = ${JSON.stringify(config)};`);
  });

  // Enable CORS manually to support APK WebViews safely (capacitor://, file://, etc.)
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });

  app.post('/api/send-email', (req,res) => sendEmail(req as any,res as any));
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server & WebSocket running on http://localhost:${PORT}`);
  });
}

startServer();
