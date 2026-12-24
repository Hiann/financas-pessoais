import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './theme.css';
import './glass.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Instala o service worker só no build de produção (no dev ele atrapalha o recarregamento).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Atualização automática: quando o app volta para a tela (ou a cada 5 minutos), confere se saiu versão nova
// comparando o script principal do index.html. Se mudou e nenhum formulário está aberto, recarrega sozinho.
if (import.meta.env.PROD) {
  const current = () => document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute('src');
  let checking = false;
  async function checkForUpdate() {
    if (checking) return;
    checking = true;
    try {
      const html = await fetch('/', { cache: 'no-store' }).then((r) => r.text());
      const latest = html.match(/<script[^>]+type="module"[^>]+src="([^"]+\/assets\/[^"]+)"/)?.[1];
      if (!latest || latest === current()) return;
      const busy = () => document.querySelector('dialog[open], .modal[open], input:focus, textarea:focus');
      if (!busy()) return location.reload();
      // Tem algo aberto: espera fechar para não perder o que está sendo digitado.
      const wait = setInterval(() => { if (!busy()) { clearInterval(wait); location.reload(); } }, 2000);
    } catch {
      // sem internet: tenta de novo depois
    } finally {
      checking = false;
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void checkForUpdate(); });
  window.addEventListener('focus', () => void checkForUpdate());
  setInterval(() => { if (document.visibilityState === 'visible') void checkForUpdate(); }, 5 * 60_000);
}
