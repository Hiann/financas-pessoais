const KEYS: [string, string][] = [
  ['N', 'Novo lançamento'],
  ['L', 'Lançamento rápido ("cinema 60")'],
  ['/', 'Buscar nos lançamentos'],
  ['1 a 9', 'Ir para uma página do menu'],
  ['←  →', 'Mês anterior / próximo'],
  ['M', 'Abrir o calendário'],
  ['F', 'Contas fixas'],
  ['C', 'Categorias'],
  ['P', 'Esconder / mostrar valores'],
  ['?', 'Mostrar esta lista'],
  ['Esc', 'Fechar janela'],
];

export function Shortcuts() {
  return (
    <ul className="shortcuts">
      {KEYS.map(([k, label]) => (
        <li key={k}>
          <kbd>{k}</kbd>
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}
