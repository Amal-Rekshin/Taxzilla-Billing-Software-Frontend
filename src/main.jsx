import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import AppEntry from './AppEntry.jsx'
import ErrorBoundary from './components/common/ErrorBoundary'
import { AuthProvider } from './context/AuthContext'
import { BackendConnectivityProvider } from './context/BackendConnectivityContext'
import { NotificationProvider } from './context/NotificationContext'
import { registerDashboardInvalidation } from './features/dashboard/dashboardInvalidation'
import './index.css'
import { PortalBrandingProvider } from './features/branding/PortalBrandingContext';
import { initWebVitalsMonitor } from './utils/perfMonitor';

if (import.meta.env.VITE_ENABLE_PERF_MONITOR === 'true') {
  initWebVitalsMonitor();
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,         // 5 min — data stays fresh; avoids redundant refetches
      gcTime: 15 * 60_000,           // 15 min — keep unused cache entries alive for fast back-nav
      refetchOnWindowFocus: false,    // Disable auto-refetch on tab focus (biggest perf win)
      refetchOnReconnect: true,       // Still refresh if network drops and reconnects
      refetchInterval: false,         // No polling
      retry: 1,
      retryDelay: 1000,
    },
  },
})

// Automatically restore queries and refetch fresh data when backend reconnects (Requirement 9)
if (typeof window !== 'undefined') {
  window.addEventListener('taxzilla:backend_reconnected', () => {
    queryClient.invalidateQueries();
  });
}

// Sales changes (payments, cancel, delete, edits, returns) refresh the dashboard numbers without a reload.
registerDashboardInvalidation(queryClient)

// Accountant & CA portal: a separate, read-only page with no Taxzilla login (features/sharedReports).
const SharedReportsPortal = lazy(() => import('./features/sharedReports/SharedReportsPortal'))
const isSharedReportsPortal = typeof window !== 'undefined' && /^\/shared\/reports\/?$/.test(window.location.pathname)

createRoot(document.getElementById('root')).render(isSharedReportsPortal ? (
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={null}>
        <SharedReportsPortal />
      </Suspense>
    </ErrorBoundary>
  </StrictMode>
) : (
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BackendConnectivityProvider>
          <BrowserRouter>
            <AuthProvider>
              {/* Portal logo of the signed-in account's Super Admin hierarchy (login page stays on the default logo). */}
              <PortalBrandingProvider>
                <NotificationProvider>
                  <AppEntry />
                </NotificationProvider>
              </PortalBrandingProvider>
            </AuthProvider>
          </BrowserRouter>
        </BackendConnectivityProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>
))
