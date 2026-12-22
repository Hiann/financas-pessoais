import { IconPlus, IconRepeat, IconUpload } from './Icons';

interface Props {
  onDemo: () => void;
  onCreate: () => void;
  onRecurring: () => void;
  onImport: () => void;
}

/** Aparece quando ainda não há nenhum lançamento: mostra por onde começar. */
export function Onboarding({ onDemo, onCreate, onRecurring, onImport }: Props) {
  return (
    <div className="onboarding">
      <div>
        <span className="cal__eyebrow">primeiros passos</span>
        <h2>Seu painel ainda está vazio</h2>
        <p className="muted">Comece por um destes caminhos. Dá para mudar tudo depois.</p>
      </div>
      <ol className="onboarding__steps">
        <li>
          <strong>1. Cadastre suas contas</strong>
          <span className="muted">O banco e a carteira, com o saldo de hoje. Assim o painel mostra quanto você tem de verdade.</span>
          <button className="btn btn--ghost btn--sm" onClick={onRecurring}><IconRepeat /> Cadastrar contas</button>
        </li>
        <li>
          <strong>2. Lance o que você gastou</strong>
          <span className="muted">Use o lançamento rápido ("cinema 60") ou o formulário completo.</span>
          <button className="btn btn--primary btn--sm" onClick={onCreate}><IconPlus /> Novo lançamento</button>
        </li>
        <li>
          <strong>3. Ou importe o extrato do banco</strong>
          <span className="muted">Arquivo CSV exportado pelo app do banco ou do cartão.</span>
          <button className="btn btn--ghost btn--sm" onClick={onImport}><IconUpload /> Importar extrato</button>
        </li>
      </ol>
      <p className="muted small">
        Só quer ver como fica? <button className="link-btn" onClick={onDemo}>Carregar dados de exemplo</button>
      </p>
    </div>
  );
}
