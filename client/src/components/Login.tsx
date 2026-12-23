import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { LogoMark } from './Logo';
import { IconEye, IconEyeOff } from './Icons';

export function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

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
    <div className="login">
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
