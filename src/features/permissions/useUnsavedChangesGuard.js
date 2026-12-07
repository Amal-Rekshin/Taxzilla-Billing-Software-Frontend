import { useCallback, useContext, useEffect, useState } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';

const pathOf = (to) => (typeof to === 'string' ? to.split(/[?#]/)[0] : to?.pathname || '');

/**
 * Asks before leaving while there are unsaved changes: in-app links and navigate() calls wait for the user's answer,
 * and closing or reloading the tab shows the browser's own question. The app uses BrowserRouter, which has no
 * useBlocker, so push/replace are held back on the navigator itself.
 *
 * The browser's Back button cannot be held back this way. Drafts live outside the page, so they are still there when
 * the user returns.
 */
export function useUnsavedChangesGuard(active, isAllowed) {
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const [pending, setPending] = useState(null);

  useEffect(() => {
    if (!active) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    const original = { push: navigator.push, replace: navigator.replace };
    for (const method of ['push', 'replace']) {
      navigator[method] = (to, ...rest) => {
        const path = pathOf(to);
        const go = () => original[method].call(navigator, to, ...rest);
        // Signing out or an expired session must never be held back.
        if (!path || /login|maintenance/.test(path) || isAllowed(path)) go();
        else setPending({ go });
      };
    }
    return () => {
      window.removeEventListener('beforeunload', warn);
      navigator.push = original.push;
      navigator.replace = original.replace;
    };
  }, [active, navigator, isAllowed]);

  return {
    blocked: Boolean(pending),
    stay: useCallback(() => setPending(null), []),
    leave: useCallback(() => {
      setPending(null);
      pending?.go();
    }, [pending]),
  };
}
