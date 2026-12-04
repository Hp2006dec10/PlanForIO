'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export default function LandingEntrance({ children }: { children: ReactNode }) {
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const main = mainRef.current;
    if (!main || typeof IntersectionObserver === 'undefined') return;

    const threshold = 0.15;
    const observer = new IntersectionObserver(entries => {
      for (const { target, intersectionRatio } of entries) {
        if (intersectionRatio < threshold) continue;
        target.setAttribute('data-entered', '');
        observer.unobserve(target);
      }
    }, { threshold });

    for (const section of main.querySelectorAll('[data-landing-entrance]')) {
      observer.observe(section);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <main ref={mainRef} className="mx-auto w-full max-w-7xl grow px-5 sm:px-8 lg:px-12">
      {children}
    </main>
  );
}
