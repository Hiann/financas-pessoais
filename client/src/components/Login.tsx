import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { LogoMark } from './Logo';
import { IconEye, IconEyeOff } from './Icons';

export function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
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
          <p className="login__hint">Digite sua senha para entrar.</p>
        </div>
        <label className="field">
          <span>Senha</span>
          <span className="password">
            <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required autoComplete="current-password" />
            <button type="button" className="password__toggle" onClick={() => setShow((v) => !v)} aria-label={show ? 'Esconder a senha' : 'Mostrar a senha'} title={show ? 'Esconder a senha' : 'Mostrar a senha'}>
              {show ? <IconEyeOff /> : <IconEye />}
            </button>
          </span>
        </label>
        {error && <p className="form__error">{error}</p>}
        <button className="btn btn--primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  );
}
