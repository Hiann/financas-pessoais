// Build para a Vercel (Build Output API v3): migra o banco, compila o front e empacota a API numa função só.
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const out = '.vercel/output';
const run = (cmd) => execSync(cmd, { stdio: 'inherit' });

rmSync(out, { recursive: true, force: true });

if (process.env.DATABASE_URL) run('npm run db:migrate');
else console.warn('DATABASE_URL não definida: migrações não rodaram.');

run('npm run build -w client');
cpSync('client/dist', `${out}/static`, { recursive: true });

const fn = `${out}/functions/api.func`;
mkdirSync(fn, { recursive: true });
await build({
  entryPoints: ['server/src/vercel.ts'],
  outfile: `${fn}/index.mjs`,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Pacotes CommonJS (express, pg) usam require dentro do ESM.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  external: ['pg-native'],
});
writeFileSync(`${fn}/.vc-config.json`, JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30 }, null, 2));

// Mesmos cabeçalhos de segurança da API também nas páginas e arquivos estáticos (servidos direto pela Vercel).
await build({ entryPoints: ['server/src/security.ts'], outfile: `${out}/.security.mjs`, bundle: true, platform: 'node', format: 'esm' });
const { SECURITY_HEADERS } = await import(new URL(`../${out}/.security.mjs`, import.meta.url).href);
rmSync(`${out}/.security.mjs`);

writeFileSync(`${out}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    { src: '^/(.*)$', headers: SECURITY_HEADERS, continue: true },
    { src: '^/api(/.*)?$', dest: '/api' },
    { handle: 'filesystem' },
    { src: '^/(.*)$', dest: '/index.html' },
  ],
}, null, 2));
console.log('Build da Vercel pronto em .vercel/output');
