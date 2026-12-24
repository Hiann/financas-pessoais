import { useEffect, useId, useRef, useState } from 'react';

/** Só o motor do Chrome (Android, Windows...) aplica filtro SVG no que está atrás do elemento. No iPhone fica o vidro sem a lente. */
const HAS_LENS = typeof navigator !== 'undefined' && /Chrome\/\d+/.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'url(#x)');

/**
 * Mapa da lente: em cada ponto perto da borda, vermelho e verde dizem para onde puxar a imagem de trás.
 * No meio não há desvio (128,128), então o conteúdo só entorta na beirada, como num vidro grosso.
 */
function lensMap(w: number, h: number, r: number, bezel: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5, py = y + 0.5;
      // Ponto mais próximo no miolo do retângulo arredondado; a distância até ele diz o quanto falta para a borda.
      const cx = Math.min(Math.max(px, r), w - r);
      const cy = Math.min(Math.max(py, r), h - r);
      const dx = px - cx, dy = py - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const t = Math.min(1, Math.max(0, 1 - (r - dist) / bezel));
      const force = 1 - Math.sqrt(1 - t * t); // perfil circular: forte só na beirada
      const i = (y * w + x) * 4;
      img.data[i] = 128 - (dx / dist) * force * 127;
      img.data[i + 1] = 128 - (dy / dist) * force * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/** Camada de vidro que preenche o elemento pai (o pai precisa de position e border-radius). */
export function LiquidGlass({ blur = 3 }: { blur?: number }) {
  const id = `vidro${useId().replace(/\W/g, '')}`;
  const ref = useRef<HTMLSpanElement>(null);
  const [lens, setLens] = useState<{ w: number; h: number; url: string } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!HAS_LENS || !el) return;
    const observer = new ResizeObserver(() => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
      if (!w || !h) return setLens(null);
      setLens((old) => {
        if (old?.w === w && old.h === h) return old;
        const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 1, w / 2, h / 2);
        const url = lensMap(w, h, radius, Math.min(22, radius));
        return url ? { w, h, url } : null;
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {lens && (
        <svg className="glass__defs" aria-hidden="true">
          <filter id={id} x="0" y="0" width={lens.w} height={lens.h} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="fosco" />
            <feImage href={lens.url} x="0" y="0" width={lens.w} height={lens.h} preserveAspectRatio="none" result="mapa" />
            <feDisplacementMap in="fosco" in2="mapa" scale="46" xChannelSelector="R" yChannelSelector="G" result="lente" />
            <feColorMatrix in="lente" type="saturate" values="1.7" />
          </filter>
        </svg>
      )}
      <span ref={ref} className="glass" aria-hidden="true" style={lens ? { backdropFilter: `url(#${id})` } : undefined} />
    </>
  );
}
