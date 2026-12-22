import { useState } from 'react';
import { api } from '../api/client';
import { BankImport } from '../components/BankImport';
import { useToast } from '../components/Toast';
import type { Category } from '../types';

export type ThemePref = 'system' | 'dark' | 'light';

interface Props {
  categories: Category[];
  theme: ThemePref;
  onTheme: (t: ThemePref) => void;
  authRequired: boolean;
  onLogout: () => void;
  onChange: () => void;
}

export function SettingsPage({ categories, theme, onTheme, authRequired, onLogout, onChange }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function restore(file: File) {
    try {
      const data = JSON.parse(await file.text());
      if (!confirm('Restaurar este backup? Os dados atuais serão substituídos pelos do arquivo.')) return;
      setBusy(true);
      const { restored } = await api.restoreBackup(data);
      toast(`Backup restaurado (${restored} registros)`);
      onChange();
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Esse arquivo não é um backup válido' : (err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function demo() {
    setBusy(true);
    try {
      const { created } = await api.loadDemo();
      toast(`${created} lançamentos de exemplo carregados`);
      onChange();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    const typed = prompt('Isso apaga TODOS os lançamentos, cartões, metas e contas fixas (as categorias ficam). Baixe um backup antes se quiser guardar.\n\nDigite APAGAR para confirmar:');
    if (typed !== 'APAGAR') return;
    await api.reset();
    toast('Todos os dados foram apagados');
    onChange();
  }

  return (
    <div className="page settings">
      <section className="card settings__block">
        <h3>Importar extrato do banco</h3>
        <BankImport categories={categories} onDone={onChange} />
      </section>

      <div className="grid-2 grid-2--even">
        <section className="card settings__block">
          <h3>Backup</h3>
          <p className="muted small">Um arquivo .json com tudo: lançamentos, categorias, cartões, metas e contas fixas. Os comprovantes (fotos) não entram.</p>
          <div className="settings__row">
            <a className="btn btn--primary" href={api.backupUrl} download>Baixar backup</a>
            <label className={`btn btn--ghost ${busy ? 'is-disabled' : ''}`}>
              Restaurar backup
              <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
            </label>
          </div>
        </section>

        <section className="card settings__block">
          <h3>Aparência</h3>
          <p className="muted small">"Automático" segue o tema do sistema (claro de dia, escuro à noite, se o seu sistema fizer isso).</p>
          <div className="tabs" role="radiogroup" aria-label="Tema">
            {(['system', 'dark', 'light'] as const).map((t) => (
              <button key={t} role="radio" aria-checked={theme === t} className={`tab ${theme === t ? 'tab--active' : ''}`} onClick={() => onTheme(t)}>
                {t === 'system' ? 'Automático' : t === 'dark' ? 'Escuro' : 'Claro'}
              </button>
            ))}
          </div>
        </section>

        <section className="card settings__block">
          <h3>Dados de exemplo</h3>
          <p className="muted small">Carrega 12 meses de lançamentos fictícios para testar o painel. Substitui os dados atuais.</p>
          <div className="settings__row">
            <button className="btn btn--ghost" disabled={busy} onClick={() => confirm('Carregar dados de exemplo? Os dados atuais serão substituídos.') && demo()}>
              Carregar exemplo
            </button>
            <button className="btn btn--danger" onClick={reset}>Apagar tudo</button>
          </div>
        </section>

        <section className="card settings__block">
          <h3>Acesso</h3>
          {authRequired ? (
            <>
              <p className="muted small">O painel está protegido por senha (definida em APP_PASSWORD no servidor). A sessão dura 30 dias neste navegador.</p>
              <button className="btn btn--ghost" onClick={onLogout}>Sair</button>
            </>
          ) : (
            <p className="muted small">
              Sem senha. Para proteger o painel, defina <code>APP_PASSWORD</code> e <code>SESSION_SECRET</code> no arquivo <code>.env</code> do servidor e reinicie.
            </p>
          )}
          <p className="muted small">
            Instale como aplicativo: no Chrome ou Edge, use o ícone de instalar na barra de endereço (no celular, "Adicionar à tela inicial").
          </p>
        </section>
      </div>
    </div>
  );
}
