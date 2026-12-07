import React, { useState, useEffect, useRef } from 'react';

/**
 * Defers rendering of heavy components (like charts and below-the-fold strips)
 * until they are scrolled near the viewport using IntersectionObserver.
 */
export function LazyViewportMount({
  children,
  rootMargin = '200px',
  minHeight = 240,
  className = '',
}) {
  const [isIntersected, setIsIntersected] = useState(() => {
    return typeof window === 'undefined' || !window.IntersectionObserver;
  });
  const containerRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.IntersectionObserver) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsIntersected(true);
            observer.disconnect();
          }
        });
      },
      { rootMargin }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, [rootMargin]);

  return (
    <div ref={containerRef} className={className} style={{ minHeight: isIntersected ? undefined : minHeight }}>
      {isIntersected ? children : null}
    </div>
  );
}
