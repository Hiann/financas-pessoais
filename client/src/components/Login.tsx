import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { LogoMark } from './Logo';
import { IconEye, IconEyeOff } from './Icons';

const ERRORS: Record<string, string> = {
  google: 'Não deu para entrar com o Google. Tente de novo.',
  'nao-autorizado': 'Essa conta Google não tem acesso a este painel.',
};

export function Login({ onDone, google = false, password: usePassword = true }: { onDone: () => void; google?: boolean; password?: boolean }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(() => {
    const code = new URLSearchParams(location.search).get('erro');
    if (code) history.replaceState(null, '', location.pathname + location.hash);
    return code ? ERRORS[code] ?? ERRORS.google : null;
  });
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const bg = useRef<HTMLDivElement>(null);

  // A luz laranja do fundo persegue o mouse com atraso suave; sem mouse, passeia devagar.
  useEffect(() => {
    const el = bg.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let tx = innerWidth / 2, ty = innerHeight * 0.35, x = tx, y = ty, raf = 0, last = 0;
    const move = (e: PointerEvent) => { tx = e.clientX; ty = e.clientY; last = performance.now(); };
    const tick = (t: number) => {
      if (t - last > 2500) {
        tx = innerWidth / 2 + Math.cos(t / 2200) * innerWidth * 0.18;
        ty = innerHeight * 0.38 + Math.sin(t / 1700) * innerHeight * 0.12;
      }
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      el.style.setProperty('--mx', `${x}px`);
      el.style.setProperty('--my', `${y}px`);
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', move);
    raf = requestAnimationFrame(tick);
    return () => { window.removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.login(password);
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login" ref={bg}>
      <form className="login__box card" onSubmit={submit}>
        <div className="login__head">
          <span className="login__mark"><LogoMark size={52} /></span>
          <h1>Finanças pessoais</h1>
          <p className="login__hint">{google ? 'Entre com sua conta Google. Cada conta vê só as próprias finanças.' : 'Digite sua senha para entrar.'}</p>
        </div>
        {google && (
          <a className="btn google-btn" href="/api/auth/google">
            <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            Entrar com Google
          </a>
        )}
        {google && usePassword && <div className="login__or"><span>ou com a senha</span></div>}
        {error && !usePassword && <p className="form__error">{error}</p>}
        {usePassword && (<>
        <label className="field">
          <span>Senha</span>
          <span className="password">
            <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoFocus={!google} required autoComplete="current-password" />
            <button type="button" className="password__toggle" onClick={() => setShow((v) => !v)} aria-label={show ? 'Esconder a senha' : 'Mostrar a senha'} title={show ? 'Esconder a senha' : 'Mostrar a senha'}>
              {show ? <IconEyeOff /> : <IconEye />}
            </button>
          </span>
        </label>
        {error && usePassword && <p className="form__error">{error}</p>}
        <button className="btn btn--primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        </>)}
      </form>
    </div>
  );
}
