import { useLocation, useNavigate } from 'react-router-dom';
import ErrorBoundary from './ErrorBoundary';

/**
 * Error boundary for the page area of a layout (Developer, Owner, Super Admin consoles): a page that fails to render shows
 * the error page with Retry, Go back and Home, while the layout's own navigation stays usable. Resets on navigation.
 */
export default function PageErrorBoundary({ children, homePath = '/home' }) {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <ErrorBoundary
      key={location.pathname}
      resetKey={location.pathname}
      onBackToHome={() => navigate(homePath)}
      onGoBack={() => (window.history.length > 1 ? navigate(-1) : navigate(homePath))}
    >
      {children}
    </ErrorBoundary>
  );
}
