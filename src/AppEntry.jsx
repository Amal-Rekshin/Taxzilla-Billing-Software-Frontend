import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import LoginPage from './components/auth/LoginPage';
import ErrorBoundary from './components/common/ErrorBoundary';
import TaxzillaLoader from './components/loading/TaxzillaLoader';
import { authStore } from './services/api';
import { recordLoginAndResolveHome } from './utils/postLogin';

/**
 * Item 12: a signed-out visitor on / or /login gets the login page alone; the full app (shell, data stores, routes) is a
 * separate chunk. It is fetched at once for a signed-in visitor, and prefetched on the login page when the browser is
 * idle or the pointer reaches the form, so signing in does not wait for it. Once the app has rendered it stays, so
 * logout and every other route behave exactly as before.
 */
const loadApp = () => import('./App.jsx');
const App = lazy(loadApp);
let appPrefetch = null;
export const prefetchApp = () => {
  if (!appPrefetch) appPrefetch = loadApp().catch((err) => { appPrefetch = null; throw err; });
  return appPrefetch;
};

const isLeanLoginPath = (pathname) => pathname === '/' || pathname === '/login';

if (typeof window !== 'undefined' && authStore.isAuthenticated()) prefetchApp().catch(() => {});

function LeanLogin({ onSignedIn }) {
  const navigate = useNavigate();
  useEffect(() => {
    const idle = window.requestIdleCallback || ((cb) => window.setTimeout(cb, 1500));
    const cancel = window.cancelIdleCallback || window.clearTimeout;
    const handle = idle(() => prefetchApp().catch(() => {}));
    return () => cancel(handle);
  }, []);
  const warm = () => { prefetchApp().catch(() => {}); };
  return (
    <div onPointerEnter={warm} onFocusCapture={warm} className="contents">
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route
          path="/login"
          element={(
            <LoginPage
              onLoginSuccess={(loggedInUser) => {
                const home = recordLoginAndResolveHome(loggedInUser);
                onSignedIn();
                navigate(home, { replace: true });
              }}
            />
          )}
        />
      </Routes>
    </div>
  );
}

export default function AppEntry() {
  const location = useLocation();
  const [appActive, setAppActive] = useState(() => authStore.isAuthenticated() || !isLeanLoginPath(location.pathname));
  const showApp = appActive || authStore.isAuthenticated() || !isLeanLoginPath(location.pathname);
  useEffect(() => {
    if (showApp && !appActive) setAppActive(true);
  }, [showApp, appActive]);

  if (!showApp) {
    return (
      <ErrorBoundary onBackToHome={() => window.location.assign('/login')}>
        <LeanLogin onSignedIn={() => setAppActive(true)} />
      </ErrorBoundary>
    );
  }
  return (
    <Suspense fallback={<TaxzillaLoader fullScreen />}>
      <App />
    </Suspense>
  );
}
