import { Component } from 'react';
import ErrorPageView from './ErrorPageView';

/**
 * ErrorBoundary
 *
 * Catches JavaScript errors anywhere in their child component tree,
 * logs those errors, and displays the Taxzilla ErrorPageView fallback UI
 * instead of the component tree that crashed.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Log error details for diagnostics
    console.error('Taxzilla ErrorBoundary caught a rendering error:', error, errorInfo);
    this.setState({ errorInfo });
    if (ErrorBoundary.isStaleModuleError(error) && typeof window !== 'undefined') {
      try {
        const lastReload = Number(window.sessionStorage.getItem('taxzilla_dep_reload_ts') || '0');
        if (Date.now() - lastReload > 10000) {
          window.sessionStorage.setItem('taxzilla_dep_reload_ts', String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {
        // sessionStorage unavailable
      }
    }
    if (typeof this.props.onError === 'function') {
      try {
        this.props.onError(error, errorInfo);
      } catch (e) {
        console.error('Error in onError callback:', e);
      }
    }
  }

  componentDidMount() {
    this.handlePopState = () => {
      if (this.state.hasError) {
        this.setState({ hasError: false, error: null, errorInfo: null });
      }
    };
    window.addEventListener('popstate', this.handlePopState);
  }

  componentWillUnmount() {
    window.removeEventListener('popstate', this.handlePopState);
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null, errorInfo: null });
    }
  }

  static isStaleModuleError(error) {
    const msg = error?.message || '';
    return (
      msg.includes('Importing a module script failed') ||
      msg.includes('dynamically imported module') ||
      msg.includes('Loading chunk') ||
      msg.includes('Outdated Optimize Dep')
    );
  }

  handleReset = () => {
    const isModuleOrNetworkError =
      ErrorBoundary.isStaleModuleError(this.state.error) ||
      this.state.error?.message?.includes('Failed to fetch') ||
      this.state.error?.message?.includes('CONNECTION_REFUSED');
    if (isModuleOrNetworkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (typeof this.props.onReset === 'function') {
      try {
        this.props.onReset();
      } catch (e) {
        console.error('Error in onReset callback:', e);
      }
    }
  };

  handleBackToHome = () => {
    this.state = { hasError: false, error: null, errorInfo: null };
    try {
      this.setState({ hasError: false, error: null, errorInfo: null });
    } catch {}
    if (typeof this.props.onBackToHome === 'function') {
      try {
        this.props.onBackToHome();
        return;
      } catch (e) {
        console.error('Error in onBackToHome callback:', e);
      }
    }
    try {
      if (window.location.pathname === '/home') {
        window.location.reload();
      } else {
        window.location.href = '/home';
      }
    } catch {
      window.location.href = '/home';
    }
  };

  handleGoBack = () => {
    this.state = { hasError: false, error: null, errorInfo: null };
    try {
      this.setState({ hasError: false, error: null, errorInfo: null });
    } catch {}
    if (typeof this.props.onGoBack === 'function') {
      try {
        this.props.onGoBack();
        return;
      } catch (e) {
        console.error('Error in onGoBack callback:', e);
      }
    }
    try {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = '/home';
      }
    } catch {
      window.location.href = '/home';
    }
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return typeof this.props.fallback === 'function'
          ? this.props.fallback({
              error: this.state.error,
              errorInfo: this.state.errorInfo,
              resetErrorBoundary: this.handleReset,
              onBackToHome: this.handleBackToHome,
              onGoBack: this.handleGoBack,
            })
          : this.props.fallback;
      }

      const isConnectionLost =
        ErrorBoundary.isStaleModuleError(this.state.error) ||
        this.state.error?.message?.includes('Failed to fetch') ||
        this.state.error?.message?.includes('CONNECTION_REFUSED');

      const customTitle = isConnectionLost
        ? 'Connection Lost'
        : (this.props.title || 'Unable to load page');

      const customMessage = isConnectionLost
        ? 'Unable to connect to the server. Please check your internet connection and try again.'
        : (this.props.message || 'Something went wrong while loading this page. Please try again or return to Home.');

      return (
        <ErrorPageView
          type="error"
          title={customTitle}
          message={customMessage}
          error={this.state.error}
          onRetry={this.handleReset}
          onBackToHome={this.handleBackToHome}
          onGoBack={this.handleGoBack}
        />
      );
    }

    return this.props.children;
  }
}
