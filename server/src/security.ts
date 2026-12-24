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
