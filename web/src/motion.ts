import { useEffect, type RefObject } from 'react';

// Slow, eased wheel scrolling (like SmartSites). Off for touch screens and reduced motion.
export function useSmoothScroll() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches) return;
    const html = document.documentElement;
    html.classList.add('smooth-js');
    let target = scrollY, cur = scrollY, raf = 0, last = 0;
    const max = () => html.scrollHeight - innerHeight;
    const loop = (t: number) => {
      const dt = last ? Math.min(t - last, 50) : 16.7;
      last = t;
      cur += (target - cur) * (1 - Math.pow(1 - 0.075, dt / 16.7));
      if (Math.abs(target - cur) < 0.5) { cur = target; raf = 0; last = 0; }
      else raf = requestAnimationFrame(loop);
      scrollTo(0, cur);
    };
    const go = (y: number) => {
      target = Math.max(0, Math.min(max(), y));
      if (!raf) { cur = scrollY; raf = requestAnimationFrame(loop); }
    };
    const scrollable = (el: Element | null) => {
      if (el?.closest('.lm-zoom-on, .overlay, .sheet-overlay, .chat-panel')) return true; // map zoom and pop-ups keep their own wheel
      for (; el && el !== document.body; el = el.parentElement)
        if (el.scrollHeight > el.clientHeight && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return true;
      return false;
    };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || scrollable(e.target as Element)) return;
      e.preventDefault();
      const k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
      go((raf ? target : scrollY) + e.deltaY * k);
    };
    const onScroll = () => {
      // keyboard, scrollbar or another script moved the page: stop easing and follow it
      if (raf && Math.abs(scrollY - cur) > 3) { cancelAnimationFrame(raf); raf = 0; last = 0; }
      if (!raf) target = cur = scrollY;
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a[href^="#"]');
      const id = a?.getAttribute('href');
      const el = id && id.length > 1 ? document.querySelector(id) : null;
      if (!el) return;
      e.preventDefault();
      go(el.getBoundingClientRect().top + scrollY - 82); // leave room for the sticky top bar
      history.replaceState(null, '', id);
    };
    addEventListener('wheel', onWheel, { passive: false });
    addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('click', onClick);
    return () => {
      cancelAnimationFrame(raf);
      html.classList.remove('smooth-js');
      removeEventListener('wheel', onWheel);
      removeEventListener('scroll', onScroll);
      document.removeEventListener('click', onClick);
    };
  }, []);
}

// Fade and slide elements marked data-reveal in as they scroll into view
export function useReveal(root: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const el = root.current;
    if (!el || !('IntersectionObserver' in window)) return;
    el.classList.add('reveal-on');
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }),
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );
    el.querySelectorAll('[data-reveal]:not(.in)').forEach((n) => io.observe(n));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
