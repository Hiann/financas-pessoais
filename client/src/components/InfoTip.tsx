import { IconInfo } from './Icons';

/** Ícone "i" que mostra uma explicação curta ao passar o mouse ou focar. */
export function InfoTip({ text }: { text: string }) {
  return (
    <span className="infotip" tabIndex={0} aria-label={text}>
      <IconInfo />
      <span className="infotip__bubble" role="tooltip">
        {text}
      </span>
    </span>
  );
}
