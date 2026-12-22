import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { Logo } from './Logo';

export function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
        <Logo />
        <div className="brand" hidden>
          <div className="brand__text">
            <h1>financas<span className="accent">.</span>pessoais</h1>
            <span className="brand__meta">acesso protegido</span>
          </div>
        </div>
        <label className="field">
          <span>Senha</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required autoComplete="current-password" />
        </label>
        {error && <p className="form__error">{error}</p>}
        <button className="btn btn--primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  );
}
