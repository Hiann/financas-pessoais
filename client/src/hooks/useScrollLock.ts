import { useEffect } from 'react';

let locks = 0;

/** Trava a rolagem da página enquanto um pop-up estiver aberto. */
export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    locks++;
    const root = document.documentElement;
    const gap = window.innerWidth - root.clientWidth;
    root.style.overflow = 'hidden';
    root.style.paddingRight = gap > 0 ? `${gap}px` : '';
    return () => {
      locks--;
      if (locks === 0) {
        root.style.overflow = '';
        root.style.paddingRight = '';
      }
    };
  }, [active]);
}
