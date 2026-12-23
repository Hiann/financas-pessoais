import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.ts';

const COOKIE = 'financas_sessao';
// A sessão vale 10 minutos e é renovada a cada pedido: fechou o site, expira 10 minutos depois.
const TTL_MS = 10 * 60_000;
// Sem SESSION_SECRET, gera um segredo ao subir: as sessões caem quando o servidor reinicia.
const secret = config.sessionSecret || randomBytes(32).toString('hex');
const failures = new Map<string, { count: number; until: number }>();

const sign = (value: string) => createHmac('sha256', secret).update(value).digest('base64url');

function readCookie(req: Request) {
  const header = req.headers.cookie ?? '';
  const match = header.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return match ? decodeURIComponent(match.slice(COOKIE.length + 1)) : null;
}

function validToken(token: string | null) {
  if (!token) return false;
  const [exp, sig] = token.split('.');
  // Recusa também tokens antigos de 30 dias: o prazo nunca passa de 10 minutos.
  if (!exp || !sig || Number(exp) < Date.now() || Number(exp) > Date.now() + TTL_MS + 5_000) return false;
  const expected = Buffer.from(sign(exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const safeEqual = (a: string, b: string) => {
  const x = createHmac('sha256', secret).update(a).digest();
  const y = createHmac('sha256', secret).update(b).digest();
  return timingSafeEqual(x, y);
};

export const authRequired = () => config.appPassword.length > 0;
export const isAuthenticated = (req: Request) => !authRequired() || validToken(readCookie(req));

function setSession(req: Request, res: Response) {
  const exp = String(Date.now() + TTL_MS);
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${exp}.${sign(exp)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${TTL_MS / 1000}${secure}`);
}

/** Diz se há sessão e, havendo, empurra o prazo para mais 10 minutos. */
export function checkSession(req: Request, res: Response) {
  const ok = isAuthenticated(req);
  if (ok && authRequired()) setSession(req, res);
  return ok;
}

/** Bloqueia a API quando há senha configurada e o pedido não tem sessão válida. */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (checkSession(req, res)) return next();
  res.status(401).json({ error: 'Entre com a senha para continuar' });
}

export function login(req: Request, res: Response) {
  const ip = req.ip ?? 'local';
  const f = failures.get(ip);
  if (f && f.until > Date.now()) {
    return void res.status(429).json({ error: 'Muitas tentativas. Espere um minuto e tente de novo.' });
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!authRequired() || !safeEqual(password, config.appPassword)) {
    const count = (f?.count ?? 0) + 1;
    failures.set(ip, { count, until: count >= 5 ? Date.now() + 60_000 : 0 });
    return void res.status(401).json({ error: 'Senha incorreta' });
  }
  failures.delete(ip);
  setSession(req, res);
  res.json({ ok: true });
}

export function logout(_req: Request, res: Response) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
  res.status(204).end();
}

/** Cookie de sessão válido por 1 minuto, para chamadas internas (conector MCP → API). */
export function internalCookie() {
  const exp = String(Date.now() + 60_000);
  return `${COOKIE}=${exp}.${sign(exp)}`;
}

/** Compara o token do conector sem vazar tempo de comparação. */
export function validMcpToken(token: string) {
  return config.mcpToken.length >= 24 && safeEqual(token, config.mcpToken);
}
