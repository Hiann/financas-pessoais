const KEYS: [string, string][] = [
  ['N', 'Novo lançamento'],
  ['/', 'Buscar nos lançamentos'],
  ['←  →', 'Mês anterior / próximo'],
  ['M', 'Abrir o calendário'],
  ['F', 'Contas fixas'],
  ['C', 'Categorias'],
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
