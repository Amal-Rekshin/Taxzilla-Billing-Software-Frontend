import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { AuthProvider } from '../context/AuthContext';

describe('Root Path Redirect Behavior', () => {
  let queryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    try {
      sessionStorage.clear();
      localStorage.clear();
    } catch {}
  });

  const renderApp = (entry) => renderToString(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

  it('renders login page directly when navigating to /login', () => {
    const html = renderApp('/login');

    expect(html).toContain('Taxzilla');
    expect(html).toContain('Log In');
    expect(html).not.toContain('Oops!');
    expect(html).not.toContain('Page not found');
  });

  it('does NOT render error page when path is "/", directing unauthenticated users to login', () => {
    const html = renderApp('/');

    // Prior to fix, visiting "/" rendered <ErrorPageView /> containing "Oops!" and "Page not found"
    // With fix, it directs to /login via <Navigate to="/login" replace /> and does not render the error page
    expect(html).not.toContain('Oops!');
    expect(html).not.toContain('Page not found');
    expect(html).not.toContain('The page you’re looking for doesn’t exist');
    expect(html).not.toContain('Page loading error');
  });

  it('does NOT render error page for unknown paths when unauthenticated, redirecting to login', () => {
    const html = renderApp('/unknown-path-test');

    expect(html).not.toContain('Oops!');
    expect(html).not.toContain('Page not found');
  });

  it('renders ErrorPageView when explicitly navigating to /404 or /error', () => {
    const html404 = renderApp('/404');
    expect(html404).toContain('Oops!');
    expect(html404).toContain('Page not found');

    const htmlError = renderApp('/error');
    expect(htmlError).toContain('Oops!');
    expect(htmlError).toContain('Page loading error');
  });
});
