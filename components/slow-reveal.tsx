'use client';

import { useEffect } from 'react';

/** Cho phần tử [data-reveal] hiện ra một lần, cùng một nhịp chậm, dù người đọc cuộn nhanh đến đâu. */
export function SlowReveal() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const watcher = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      target.setAttribute('data-state', 'seen');
      watcher.unobserve(target);
    }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('[data-reveal]').forEach(node => {
      // thứ đang nằm trong màn hình thì để yên, tránh chớp
      if (node.getBoundingClientRect().top < window.innerHeight) return;
      node.setAttribute('data-state', 'wait');
      watcher.observe(node);
    });
    return () => watcher.disconnect();
  }, []);
  return null;
}
