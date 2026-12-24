import type { NextFunction, Request, Response } from 'express';

/**
 * Política de segurança do conteúdo: o navegador só carrega script e dados do próprio site
 * (e as fontes/fotos do Google). Bloqueia script injetado, iframe de outro site e envio de formulário para fora.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.googleusercontent.com",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': CSP,
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  next();
}

/**
 * Proteção contra CSRF: pedido que muda dados (POST/PUT/PATCH/DELETE) vindo do navegador
 * precisa ter Origin igual ao do próprio site. O conector MCP (servidor a servidor) fica de fora.
 */
export function sameOrigin(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.path.startsWith('/api/mcp/')) return next();
  const origin = req.headers.origin ?? (req.headers.referer ? new URL(req.headers.referer).origin : null);
  if (!origin) return next(); // sem Origin = não é navegador de outro site (curl, apps); a sessão ainda é exigida
  const host = req.headers['x-forwarded-host'] ?? req.headers.host;
  let ok = false;
  try { ok = new URL(origin).host === host; } catch { ok = false; }
  if (!ok) return void res.status(403).json({ error: 'Pedido de outro site bloqueado' });
  next();
}

/** IP real de quem fez o pedido. Na Vercel vem do x-real-ip, que a própria Vercel preenche (não dá para falsificar). */
export function clientIp(req: Request) {
  if (process.env.VERCEL) {
    const real = req.headers['x-real-ip'];
    if (typeof real === 'string' && real) return real;
  }
  return req.socket.remoteAddress ?? 'local';
}

// ---- Limite de pedidos por IP (contra robôs e sobrecarga) ----
const buckets = new Map<string, { count: number; reset: number }>();
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k);
}, 60_000).unref();

/** Até `max` pedidos por IP a cada `windowMs`. Passou disso, responde 429 até a janela virar. */
export function rateLimit(name: string, max: number, windowMs: number, only?: (req: Request) => boolean) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (only && !only(req)) return next();
    const key = `${name}:${clientIp(req)}`;
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || b.reset < now) buckets.set(key, (b = { count: 0, reset: now + windowMs }));
    b.count++;
    if (b.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((b.reset - now) / 1000)));
      return void res.status(429).json({ error: 'Muitos pedidos seguidos. Espere um pouco.' });
    }
    next();
  };
}
export const isWrite = (req: Request) => !['GET', 'HEAD', 'OPTIONS'].includes(req.method);

// ---- Conferência do arquivo enviado (o conteúdo precisa bater com o tipo declarado) ----
const MAGIC: Record<string, (b: Buffer) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/gif': (b) => b.subarray(0, 4).toString('latin1') === 'GIF8',
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
};
export const fileMatchesMime = (mime: string, buffer: Buffer) => MAGIC[mime]?.(buffer) ?? false;

// ---- Registro de segurança (app.security_log) ----
type Q = { query: (sql: string, params?: unknown[]) => Promise<unknown> };
let logPool: Q | null = null;
export const setSecurityLogPool = (p: Q) => void (logPool = p);
/** Guarda um evento de segurança (entrada, bloqueio, backup, apagar tudo...). Nunca derruba o pedido se falhar. */
export function securityLog(event: string, req: Request | null, detail: string | null = null, userId: number | null = null) {
  if (!logPool) return;
  const ip = req ? clientIp(req).slice(0, 64) : null;
  const ua = req ? String(req.headers['user-agent'] ?? '').slice(0, 200) : null;
  logPool
    .query('INSERT INTO app.security_log (event, ip, user_agent, detail, user_id) VALUES (?, ?, ?, ?, ?)', [event, ip, ua, detail?.slice(0, 300) ?? null, userId])
    .catch(() => {});
}
