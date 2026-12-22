import { useId } from 'react';

/** Marca do app: quadrado laranja com três barras subindo (dinheiro crescendo). */
export function LogoMark({ size = 30 }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className="logo__mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fb923c" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${id})`} />
      <rect x="8" y="17" width="4" height="7" rx="2" fill="#fff" opacity="0.55" />
      <rect x="14" y="13" width="4" height="11" rx="2" fill="#fff" opacity="0.8" />
      <rect x="20" y="8" width="4" height="16" rx="2" fill="#fff" />
    </svg>
  );
}

export function Logo({ hideTextClass = '' }: { hideTextClass?: string }) {
  return (
    <span className="logo">
      <LogoMark />
      <span className={`logo__text ${hideTextClass}`}>
        <strong>Finanças</strong>
        <small>pessoais</small>
      </span>
    </span>
  );
}
