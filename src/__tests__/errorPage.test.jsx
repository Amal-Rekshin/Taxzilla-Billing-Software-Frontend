import React, { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ErrorBoundary from '../components/common/ErrorBoundary';
import ErrorPageView from '../components/common/ErrorPageView';

describe('ErrorPageView Component', () => {
  it('renders default 404 page correctly with Taxzilla branding and actions', () => {
    const html = renderToString(
      <MemoryRouter>
        <ErrorPageView />
      </MemoryRouter>
    );

    expect(html).toContain('Oops!');
    expect(html).toContain('Page not found');
    expect(html).toContain('The page you’re looking for doesn’t exist or may have moved.');
    expect(html).toContain('Back to Home');
    expect(html).toContain('Go Back');
    expect(html).toContain('Taxzilla Accounts Solutions');
  });

  it('renders error page when type="error" or an error object is passed', () => {
    const testError = new Error('ChunkLoadError: Failed to fetch module');
    const html = renderToString(
      <MemoryRouter>
        <ErrorPageView type="error" error={testError} />
      </MemoryRouter>
    );

    expect(html).toContain('Oops!');
    expect(html).toContain('Page loading error');
    expect(html).toContain('An unexpected error occurred while loading this page');
    expect(html).toContain('Back to Home');
    expect(html).toContain('Go Back');
    // Stack traces are for developers only; other accounts never see them.
    expect(html).not.toContain('Technical Details');
  });

  it('shows Technical Details to a Developer account only', () => {
    localStorage.setItem('taxzilla_account_type', 'DEVELOPER');
    try {
      const html = renderToString(
        <MemoryRouter>
          <ErrorPageView type="error" error={new Error('ChunkLoadError: Failed to fetch module')} />
        </MemoryRouter>
      );
      expect(html).toContain('Technical Details');
    } finally {
      localStorage.removeItem('taxzilla_account_type');
    }
  });

  it('supports custom title and message props', () => {
    const html = renderToString(
      <MemoryRouter>
        <ErrorPageView
          title="Custom Missing View"
          message="This specific section is temporarily unavailable."
        />
      </MemoryRouter>
    );

    expect(html).toContain('Custom Missing View');
    expect(html).toContain('This specific section is temporarily unavailable.');
  });
});

describe('ErrorBoundary Component', () => {

  const GoodComponent = () => (
    <div data-testid="good-content">Healthy Page Content</div>
  );

  it('renders children normally when there is no error', () => {
    const html = renderToString(
      <ErrorBoundary>
        <GoodComponent />
      </ErrorBoundary>
    );

    expect(html).toContain('Healthy Page Content');
    expect(html).not.toContain('Oops!');
  });

  it('renders fallback error page and handles navigation callbacks', () => {
    const boundary = new ErrorBoundary({
      onBackToHome: vi.fn(),
      onGoBack: vi.fn(),
    });
    boundary.state = { hasError: true, error: new Error('Simulated Crash') };

    const rendered = boundary.render();
    expect(rendered.props.type).toBe('error');
    expect(rendered.props.title).toBe('Unable to load page');
    expect(typeof boundary.handleBackToHome).toBe('function');
    expect(typeof boundary.handleGoBack).toBe('function');

  });

  // Mounted for real: the reset goes through setState (the component no longer writes this.state directly).
  it('Back to Home clears the error of a mounted boundary and calls the callback', async () => {
    let broken = true; // the page crashes until the fault is gone
    const CrashOnce = () => {
      if (broken) throw new Error('Simulated Crash');
      return <div>Recovered</div>;
    };
    const onBackToHome = vi.fn();
    const ref = createRef();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => {
      root.render(<MemoryRouter><ErrorBoundary ref={ref} onBackToHome={onBackToHome}><CrashOnce /></ErrorBoundary></MemoryRouter>);
    });
    expect(ref.current.state.hasError).toBe(true);
    broken = false;
    await act(async () => ref.current.handleBackToHome());
    expect(ref.current.state.hasError).toBe(false);
    expect(onBackToHome).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Recovered');
    await act(async () => root.unmount());
    container.remove();
    spy.mockRestore();
  });
});
