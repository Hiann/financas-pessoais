import { IconLeft, IconRight } from './Icons';
import { addMonths, currentMonth, monthLabel } from '../utils/format';

interface Props {
  month: string;
  onChange: (month: string) => void;
}

export function MonthPicker({ month, onChange }: Props) {
  const isCurrent = month === currentMonth();
  return (
    <div className="month-picker">
      <button className="icon-btn" onClick={() => onChange(addMonths(month, -1))} aria-label="Mês anterior">
        <IconLeft />
      </button>
      <span className="month-picker__label">{monthLabel(month)}</span>
      <button className="icon-btn" onClick={() => onChange(addMonths(month, 1))} aria-label="Próximo mês">
        <IconRight />
      </button>
      {!isCurrent && (
        <button className="month-picker__today" onClick={() => onChange(currentMonth())}>
          hoje
        </button>
      )}
    </div>
  );
}
