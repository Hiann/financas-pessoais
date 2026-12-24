import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.ts';
import { asUser } from './db/connection.ts';
import type { User, Users } from './db/users.ts';
import type { Pool } from './db/connection.ts';
import { clientIp, securityLog } from './security.ts';

const COOKIE = 'financas_sessao';
const STATE_COOKIE = 'financas_google';
// A sessão vale 10 minutos e é renovada a cada pedido: fechou o site, expira 10 minutos depois.
const TTL_MS = 10 * 60_000;
// Sem SESSION_SECRET, gera um segredo ao subir: as sessões caem quando o servidor reinicia.
const secret = config.sessionSecret || randomBytes(32).toString('hex');
/** Id 0 = dono entrando pela senha (dados do schema public). */
const OWNER = 0;

let users: Users | null = null;
export const setUsers = (u: Users) => void (users = u);
let limiterPool: Pool | null = null;
export const setLimiterPool = (p: Pool) => void (limiterPool = p);

// ---- Bloqueio de força bruta ----
// Por IP: 5 erros seguidos bloqueiam 1 minuto, e o bloqueio dobra a cada novo erro (até 30 min).
// No geral: mais de 50 erros em 15 minutos (ataque de vários IPs) trava a senha por 15 minutos; o login com Google continua.
const memory = new Map<string, { count: number; until: number; at: number }>();
export async function lockedFor(key: string): Promise<number> {
  if (!limiterPool) {
    const m = memory.get(key);
    return m && m.until > Date.now() ? m.until - Date.now() : 0;
  }
  const [rows] = await limiterPool.query(
    "SELECT EXTRACT(EPOCH FROM (locked_until - NOW())) * 1000 AS ms FROM app.login_attempts WHERE key IN (?, 'global') AND locked_until > NOW() ORDER BY locked_until DESC LIMIT 1",
    [key],
  );
  return rows[0] ? Number(rows[0].ms) : 0;
}
export async function registerFailure(key: string) {
  if (!limiterPool) {
    const m = memory.get(key);
    const count = m && Date.now() - m.at < 15 * 60_000 ? m.count + 1 : 1;
    memory.set(key, { count, at: Date.now(), until: count >= 5 ? Date.now() + Math.min(30 * 60_000, 60_000 * 2 ** (count - 5)) : 0 });
    return;
  }
  for (const [k, limit, base, max] of [[key, 5, 60, 1800], ['global', 50, 900, 900]] as const) {
    await limiterPool.query(
      `INSERT INTO app.login_attempts (key, count, updated_at) VALUES (?, 1, NOW())
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN app.login_attempts.updated_at < NOW() - INTERVAL '15 minutes' THEN 1 ELSE app.login_attempts.count + 1 END,
         updated_at = NOW()`,
      [k],
    );
    await limiterPool.query(
      `UPDATE app.login_attempts SET locked_until = NOW() + LEAST(?, ? * POWER(2, GREATEST(count - ?, 0))) * INTERVAL '1 second'
       WHERE key = ? AND count >= ?`,
      [max, base, limit, k, limit],
    );
  }
}
async function clearFailures(key: string) {
  memory.delete(key);
  await limiterPool?.query('DELETE FROM app.login_attempts WHERE key = ?', [key]);
}

const sign = (value: string) => createHmac('sha256', secret).update(value).digest('base64url');

function readCookie(req: Request, name = COOKIE) {
  const header = req.headers.cookie ?? '';
  const match = header.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

/** Token = validade.idDoUsuario.assinatura. Devolve o id ou null. */
function readToken(token: string | null): number | null {
  if (!token) return null;
  const [exp, uid, sig] = token.split('.');
  // Recusa tokens antigos (sem id) e prazos maiores que 10 minutos.
  if (!exp || !uid || !sig || Number(exp) < Date.now() || Number(exp) > Date.now() + TTL_MS + 5_000) return null;
  const expected = Buffer.from(sign(`${exp}.${uid}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return Number(uid);
}

const safeEqual = (a: string, b: string) => {
  const x = createHmac('sha256', secret).update(a).digest();
  const y = createHmac('sha256', secret).update(b).digest();
  return timingSafeEqual(x, y);
};

export const googleEnabled = () => config.google.clientId !== '' && config.google.clientSecret !== '';
export const passwordEnabled = () => config.appPassword.length > 0;
export const authRequired = () => passwordEnabled() || googleEnabled();

const isSecure = (req: Request) => req.secure || req.headers['x-forwarded-proto'] === 'https';

function setSession(req: Request, res: Response, uid: number) {
  const exp = String(Date.now() + TTL_MS);
  const secure = isSecure(req) ? '; Secure' : '';
  // Lax (e não Strict) para o cookie valer na volta do Google, que é uma navegação vinda de outro site.
  res.append('Set-Cookie', `${COOKIE}=${exp}.${uid}.${sign(`${exp}.${uid}`)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${TTL_MS / 1000}${secure}`);
}

/** Quem está logado (id), renovando o prazo. null = sem sessão. Sem login configurado, todo mundo é o dono. */
export function sessionUser(req: Request, res: Response): number | null {
  if (!authRequired()) return OWNER;
  const uid = readToken(readCookie(req));
  if (uid !== null) setSession(req, res, uid);
  return uid;
}

async function schemaOf(uid: number): Promise<{ schema: string; user: User | null } | null> {
  if (uid === OWNER) return { schema: 'public', user: null };
  const user = await users?.byId(uid);
  return user ? { schema: user.schema, user } : null;
}

/** Bloqueia a API sem sessão e roda o resto do pedido com os dados da pessoa logada. */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const uid = sessionUser(req, res);
  const found = uid === null ? null : await schemaOf(uid).catch(() => null);
  if (!found) return void res.status(401).json({ error: 'Entre para continuar' });
  res.locals.user = found.user;
  asUser(found.schema, next);
}

/** Estado da sessão para a tela de login. */
export async function sessionInfo(req: Request, res: Response) {
  const uid = sessionUser(req, res);
  const found = uid === null ? null : await schemaOf(uid).catch(() => null);
  res.json({
    required: authRequired(),
    authenticated: !!found,
    google: googleEnabled(),
    password: passwordEnabled(),
    user: found?.user ? { email: found.user.email, name: found.user.name, picture: found.user.picture } : null,
  });
}

export async function login(req: Request, res: Response) {
  const key = `ip:${clientIp(req)}`.slice(0, 80);
  const wait = await lockedFor(key);
  if (wait > 0) {
    res.setHeader('Retry-After', String(Math.ceil(wait / 1000)));
    return void res.status(429).json({ error: `Muitas tentativas. Tente de novo em ${Math.max(1, Math.ceil(wait / 60_000))} min, ou entre com o Google.` });
  }
  const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 200) : '';
  if (!passwordEnabled() || !safeEqual(password, config.appPassword)) {
    await registerFailure(key);
    if ((await lockedFor(key)) > 0) securityLog('senha_bloqueada', req, 'muitas tentativas erradas');
    // Pequena espera fixa: deixa a força bruta bem mais lenta e não revela nada pelo tempo de resposta.
    await new Promise((r) => setTimeout(r, 400));
    return void res.status(401).json({ error: 'Senha incorreta' });
  }
  await clearFailures(key);
  securityLog('entrou_senha', req, null, 0);
  setSession(req, res, OWNER);
  res.json({ ok: true });
}

export function logout(_req: Request, res: Response) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  res.status(204).end();
}

// ---- Google (OAuth 2.0, fluxo de código) ----

const baseUrl = (req: Request) => {
  const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0] ?? req.protocol;
  return `${proto}://${req.headers['x-forwarded-host'] ?? req.headers.host}`;
};
const redirectUri = (req: Request) => `${baseUrl(req)}/api/auth/google/callback`;

export function googleStart(req: Request, res: Response) {
  if (!googleEnabled()) return void res.redirect('/?erro=google');
  const state = randomBytes(16).toString('base64url');
  const secure = isSecure(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${STATE_COOKIE}=${state}.${sign(state)}; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=600${secure}`);
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: redirectUri(req),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

export async function googleCallback(req: Request, res: Response) {
  const fail = (motivo: string) => res.redirect(`/?erro=${motivo}`);
  const saved = readCookie(req, STATE_COOKIE) ?? '';
  const [state, sig] = saved.split('.');
  res.append('Set-Cookie', `${STATE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=0`);
  if (!googleEnabled() || !state || !sig || sig !== sign(state) || req.query.state !== state || typeof req.query.code !== 'string') return fail('google');

  // Troca o código pelo id_token direto com o Google (servidor a servidor, por HTTPS).
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: req.query.code,
      client_id: config.google.clientId,
      client_secret: config.google.clientSecret,
      redirect_uri: redirectUri(req),
      grant_type: 'authorization_code',
    }),
  }).catch(() => null);
  if (!tokenRes?.ok) return fail('google');
  const { id_token } = (await tokenRes.json()) as { id_token?: string };
  const payload = id_token ? JSON.parse(Buffer.from(id_token.split('.')[1] ?? '', 'base64url').toString('utf8')) : null;
  const okIssuer = payload && ['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss);
  if (!okIssuer || payload.aud !== config.google.clientId || !payload.email || payload.email_verified !== true || payload.exp * 1000 < Date.now()) return fail('google');

  const email = String(payload.email).toLowerCase();
  const allowed = config.allowedEmails.length === 0 || email === config.ownerEmail || config.allowedEmails.includes(email);
  if (!allowed || !users) {
    securityLog('google_recusado', req, email);
    return fail('nao-autorizado');
  }
  const user = await users.findOrCreate(email, payload.name ?? null, payload.picture ?? null);
  setSession(req, res, user.schema === 'public' ? OWNER : user.id);
  securityLog('entrou_google', req, email, user.schema === 'public' ? OWNER : user.id);
  res.redirect('/');
}

// ---- Conector MCP ----

/** Cookie de sessão válido por 1 minuto, para chamadas internas (conector MCP → API) em nome de alguém. */
export function internalCookie(uid = OWNER) {
  const exp = String(Date.now() + 60_000);
  return `${COOKIE}=${exp}.${uid}.${sign(`${exp}.${uid}`)}`;
}

/** Resolve o token do endereço do conector: o MCP_TOKEN é o do dono; cada outra pessoa tem o seu. */
export async function mcpUser(token: string): Promise<number | null> {
  if (config.mcpToken.length >= 24 && safeEqual(token, config.mcpToken)) return OWNER;
  if (token.length < 24 || !users) return null;
  const user = await users.byMcpToken(token).catch(() => null);
  return user && user.mcpToken && safeEqual(token, user.mcpToken) ? user.id : null;
}
