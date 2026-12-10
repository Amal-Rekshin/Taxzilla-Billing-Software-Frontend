import { useEffect, useState } from 'react';

/** Returns true when viewport width is below the Tailwind `md` breakpoint (768px). */
export default function useIsMobile(breakpointPx = 768) {
  const getMatches = () => {
    if (typeof window === 'undefined') return false;
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia(`(max-width: ${breakpointPx - 1}px)`).matches;
    }
    return window.innerWidth > 0 && window.innerWidth < breakpointPx;
  };

  const [isMobile, setIsMobile] = useState(getMatches);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const query = `(max-width: ${breakpointPx - 1}px)`;
    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia(query);
      const onChange = (e) => setIsMobile(e.matches);
      setIsMobile(mql.matches);
      mql.addEventListener?.('change', onChange);
      return () => mql.removeEventListener?.('change', onChange);
    }
    const onResize = () => setIsMobile(window.innerWidth > 0 && window.innerWidth < breakpointPx);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [breakpointPx]);

  return isMobile;
}
