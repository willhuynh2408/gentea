'use client';

import { useEffect, useRef } from 'react';
import './tea-contours.css';

const rings = 13;

/** Đường đồng mức đồi chè, trôi nhẹ theo con trỏ trên phần tử cha. */
export function TeaContours({ className = '' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = ref.current, host = svg?.parentElement;
    if (!svg || !host || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const box = host.getBoundingClientRect();
      svg.style.setProperty('--mx', String((event.clientX - box.left) / box.width - .5));
      svg.style.setProperty('--my', String((event.clientY - box.top) / box.height - .5));
    };
    host.addEventListener('pointermove', move);
    return () => host.removeEventListener('pointermove', move);
  }, []);

  return <svg ref={ref} className={'tea-contours ' + className} viewBox="0 0 1000 1000" aria-hidden="true">
    {Array.from({ length: rings }, (_, i) => <g key={i} style={{ translate: `calc(var(--mx,0) * ${(16 - i) * 4}px) calc(var(--my,0) * ${(16 - i) * 4}px)` }}>
      <path style={{ animationDelay: `${-i * .7}s` }} d={`M500 ${60 + i * 27}C${740 - i * 14} ${40 + i * 30},${980 - i * 30} ${280 + i * 10},${900 - i * 25} ${520 - i * 3}S${640 - i * 6} ${960 - i * 29},${430 + i * 4} ${900 - i * 25}S${40 + i * 29} ${700 - i * 12},${90 + i * 26} ${450 + i * 3}S${270 + i * 15} ${80 + i * 25},500 ${60 + i * 27}Z`} />
    </g>)}
  </svg>;
}
