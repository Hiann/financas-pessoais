const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brlShort = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Modo privacidade: esconde os valores (útil ao compartilhar a tela). */
let privacy = typeof document !== 'undefined' && document.documentElement.dataset.privacy === 'on';
export function setPrivacy(on: boolean) {
  privacy = on;
  document.documentElement.dataset.privacy = on ? 'on' : '';
  localStorage.setItem('financas_privacy', on ? '1' : '0');
}
export const isPrivate = () => privacy;

export const money = (n: number) => (privacy ? 'R$ ••••' : brl.format(n));
export const moneyShort = (n: number) => (privacy ? '••' : `R$ ${brlShort.format(n)}`);
/** Valor sem esconder, para campos de formulário. */
export const moneyPlain = (n: number) => brl.format(n);

export function monthLabel(month: string, short = false) {
  const [y, m] = month.split('-').map(Number);
  const name = MONTHS[m - 1];
  return short ? `${name.slice(0, 3)}/${String(y).slice(2)}` : `${name} de ${y}`;
}

export function addMonths(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function today() {
  const d = new Date();
  return `${currentMonth()}-${String(d.getDate()).padStart(2, '0')}`;
}

export const dateLabel = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');

/** Variação percentual, ou null quando não há base de comparação. */
export function change(current: number, previous: number) {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const daysInMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export const PAYMENT_LABELS: Record<string, string> = { pix: 'Pix', debito: 'Débito', credito: 'Crédito', dinheiro: 'Dinheiro', boleto: 'Boleto' };
