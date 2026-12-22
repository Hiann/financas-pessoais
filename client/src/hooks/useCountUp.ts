import { useEffect, useRef, useState } from 'react';

/** Anima um número do valor anterior até o novo (ex.: ao trocar de mês). */
export function useCountUp(target: number, duration = 600) {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const initial = from.current;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || initial === target) {
      setValue(target);
      from.current = target;
      return;
    }
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(initial + (target - initial) * eased);
      if (p < 1) frame = requestAnimationFrame(tick);
      else from.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      from.current = target;
    };
  }, [target, duration]);
  return value;
}
