// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequirePermission, usePermission } from '../components/auth/PermissionGuards';
import ApiExplorerStatsCards from '../components/views/developer/api-explorer/ApiExplorerStatsCards';
import EndpointDocumentationTab from '../components/views/developer/api-explorer/EndpointDocumentationTab';
import EndpointSidebar from '../components/views/developer/api-explorer/EndpointSidebar';
import ProductionWriteConfirmModal from '../components/views/developer/api-explorer/ProductionWriteConfirmModal';
import RequestBuilder from '../components/views/developer/api-explorer/RequestBuilder';
import ResponseViewer from '../components/views/developer/api-explorer/ResponseViewer';
import { authStore } from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('Phase 4 Frontend API Explorer Components', () => {
  let container;
  let root;

  beforeEach(() => {
    authStore.clear(true);
    if (container) {
      container.remove();
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  it('ApiExplorerStatsCards renders stats and switches scope filter (Real / Demo / All)', async () => {
    const statsData = {
      scope: 'REAL',
      totalEndpoints: 42,
      totalRequests: 150,
      successfulRequests: 142,
      failedRequests: 8,
      avgResponseTimeMs: 45.2,
    };

    const handleScopeChange = vi.fn();

    await act(async () => {
      root.render(
        <ApiExplorerStatsCards
          stats={statsData}
          scope="REAL"
          onScopeChange={handleScopeChange}
          isLoading={false}
          isError={false}
        />
      );
    });

    const text = container.textContent || '';
    expect(text).toContain('42');
    expect(text).toContain('150');
    expect(text).toContain('94.7%');
    expect(text).toContain('45.2ms');
    expect(text).toContain('Real Traffic');
    expect(text).toContain('Demo Mode');
    expect(text).toContain('All Requests');

    // Click Demo filter button
    const demoBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Demo Mode')
    );
    expect(demoBtn).toBeDefined();
    await act(async () => {
      demoBtn.click();
    });
    expect(handleScopeChange).toHaveBeenCalledWith('DEMO');
  });

  it('EndpointSidebar renders categories, endpoint counts, badges, and filters via search', async () => {
    const categories = [
      { name: 'Invoices' },
      { name: 'Parties' },
    ];
    const endpoints = [
      { id: 'ep-1', name: 'List Invoices', category: 'Invoices', method: 'GET', path: '/api/invoices' },
      { id: 'ep-2', name: 'Create Invoice', category: 'Invoices', method: 'POST', path: '/api/invoices' },
      { id: 'ep-3', name: 'Get Party', category: 'Parties', method: 'GET', path: '/api/parties/{id}' },
    ];

    const handleSelectEndpoint = vi.fn();

    await act(async () => {
      root.render(
        <EndpointSidebar
          categories={categories}
          endpoints={endpoints}
          selectedEndpointId="ep-1"
          onSelectEndpoint={handleSelectEndpoint}
          isLoading={false}
        />
      );
    });

    let text = container.textContent || '';
    expect(text).toContain('Invoices');
    expect(text).toContain('List Invoices');
    expect(text).toContain('Create Invoice');
    expect(text).toContain('Parties');

    // Select second endpoint
    const postItem = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Create Invoice')
    );
    expect(postItem).toBeDefined();
    await act(async () => {
      postItem.click();
    });
    expect(handleSelectEndpoint).toHaveBeenCalledWith(endpoints[1]);

    // Test search filter input
    const searchInput = container.querySelector('input[placeholder*="Filter"]');
    expect(searchInput).not.toBeNull();
    await act(async () => {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      ).set;
      nativeInputValueSetter.call(searchInput, 'Party');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      searchInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    text = container.textContent || '';
    expect(text).toContain('Get Party');
  });

  it('RequestBuilder shows DEMO banner, reset button, and path param detection', async () => {
    const environments = [
      { id: 'env-demo', name: 'Demo Sandbox', type: 'DEMO', baseUrl: 'https://demo.taxzilla.in' },
      { id: 'env-prod', name: 'Production', type: 'PRODUCTION', baseUrl: 'https://api.taxzilla.in' },
    ];

    const handleResetDemo = vi.fn();
    const handleSend = vi.fn();

    await act(async () => {
      root.render(
        <RequestBuilder
          environments={environments}
          selectedEnvId="env-demo"
          method="GET"
          path="/api/items/{id}/details"
          pathParams={{ id: '101' }}
          queryParams={{}}
          headers={{}}
          authMode="NONE"
          bearerToken=""
          body=""
          onResetDemo={handleResetDemo}
          onSendRequest={handleSend}
        />
      );
    });

    const text = container.textContent || '';
    expect(text).toContain('DEMO MODE ACTIVE');
    expect(text).toContain('Reset Demo State');

    // Click Reset Demo State
    const resetBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Reset Demo State')
    );
    expect(resetBtn).toBeDefined();
    await act(async () => {
      resetBtn.click();
    });
    expect(handleResetDemo).toHaveBeenCalled();

    // Verify path param {id} was detected
    expect(text).toContain('Path Params (1)');
  });

  it('ProductionWriteConfirmModal renders warnings and executes confirmed write', async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    await act(async () => {
      root.render(
        <ProductionWriteConfirmModal
          isOpen={true}
          method="DELETE"
          fullUrl="https://api.taxzilla.in/api/items/99"
          organizationName="Acme Enterprise"
          onConfirm={onConfirm}
          onClose={onClose}
        />
      );
    });

    const text = container.textContent || '';
    expect(text).toContain('Confirm Production Write Operation');
    expect(text).toContain('https://api.taxzilla.in/api/items/99');
    expect(text).toContain('DELETE');
    expect(text).toContain('Acme Enterprise');
    expect(text).toContain('High-Impact Mutation Notice');

    // Confirm button is initially disabled until checkbox is checked
    const confirmBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Confirm & Execute Write')
    );
    expect(confirmBtn.disabled).toBe(true);

    const checkbox = container.querySelector('input[type="checkbox"]');
    await act(async () => {
      checkbox.click();
    });
    expect(confirmBtn.disabled).toBe(false);

    await act(async () => {
      confirmBtn.click();
    });
    expect(onConfirm).toHaveBeenCalled();
  });

  it('ResponseViewer renders status, duration, size, and switches tabs (JSON, Raw, Preview, Headers)', async () => {
    const sampleResponse = {
      status: 200,
      durationMs: 42,
      sizeBytes: 512,
      headers: {
        'content-type': 'application/json',
        'x-demo-mode': 'true',
      },
      body: '{"success":true,"message":"Operation completed"}',
      isError: false,
    };

    await act(async () => {
      root.render(
        <ResponseViewer
          response={sampleResponse}
          isExecuting={false}
        />
      );
    });

    const text = container.textContent || '';
    expect(text).toContain('200');
    expect(text).toContain('42 ms');
    expect(text).toContain('512 B');
    expect(text).toContain('Demo Response');
    expect(text).toContain('Pretty');
    expect(text).toContain('Raw');
    expect(text).toContain('Preview');
    expect(text).toContain('Headers');

    // Switch to Raw tab
    const rawTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.trim() === 'Raw'
    );
    await act(async () => {
      rawTab.click();
    });
    expect(container.textContent).toContain('Operation completed');

    // Switch to Headers tab
    const headersTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Headers')
    );
    await act(async () => {
      headersTab.click();
    });
    expect(container.textContent).toContain('content-type');
    expect(container.textContent).toContain('x-demo-mode');

    // Switch to Preview tab - verify iframe sandbox
    const previewTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.trim() === 'Preview'
    );
    await act(async () => {
      previewTab.click();
    });
    const iframe = container.querySelector('iframe');
    expect(iframe).toBeDefined();
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts');
  });

  it('EndpointDocumentationTab renders parameters, auth, and sample schemas', async () => {
    const docData = {
      id: 'ep-get-invoice',
      name: 'Get Invoice Details',
      category: 'Invoices',
      method: 'GET',
      path: '/api/invoices/{id}',
      description: 'Fetches detailed invoice representation with lines and taxes.',
      authRequired: true,
      requiredPermissions: ['invoices.read'],
      pathParameters: [
        { name: 'id', type: 'LONG', required: true, description: 'Invoice database ID' },
      ],
      queryParameters: [],
      sampleRequest: '',
      sampleResponse: '{"id":100,"number":"INV-001","total":1500.00}',
      errorResponses: [
        { status: 404, message: 'Invoice not found' },
        { status: 401, message: 'Unauthorized' },
      ],
    };

    await act(async () => {
      root.render(
        <EndpointDocumentationTab
          documentation={docData}
          isLoading={false}
        />
      );
    });

    const text = container.textContent || '';
    expect(text).toContain('Get Invoice Details');
    expect(text).toContain('Fetches detailed invoice representation');
    expect(text).toContain('invoices.read');
    expect(text).toContain('Invoice database ID');
    expect(text).toContain('Sample Response (200 OK)');
  });

  it('Permission guards correctly grant API Explorer permissions for Developer role', async () => {
    authStore.setUser({
      email: 'dev@taxzilla.in',
      accountType: 'DEVELOPER',
      role: 'ROLE_DEVELOPER',
      level: 1,
      permissionCodes: [], // empty; relies on DEVELOPER_ALLOWED_CODES
    });

    function Probe({ code }) {
      const allowed = usePermission(code);
      return <span data-testid="guard-probe">{allowed ? 'ALLOWED' : 'DENIED'}</span>;
    }

    await act(async () => {
      root.render(
        <MemoryRouter>
          <div>
            <Probe code="api_explorer:view" />
            <RequirePermission code="api_explorer:view" fallback={<span>NO_ACCESS</span>}>
              <span>EXPLORER_VIEW_OK</span>
            </RequirePermission>
            <RequirePermission code="api_explorer:manage_environments" fallback={<span>NO_ENV_MANAGE</span>}>
              <span>ENV_MANAGE_OK</span>
            </RequirePermission>
          </div>
        </MemoryRouter>
      );
    });

    const text = container.textContent || '';
    expect(text).toContain('ALLOWED');
    expect(text).toContain('EXPLORER_VIEW_OK');
    expect(text).toContain('ENV_MANAGE_OK');
    expect(text).not.toContain('NO_ACCESS');
    expect(text).not.toContain('NO_ENV_MANAGE');
  });

  it('ApiExplorer supports adaptive light mode in Owner Panel and emerald green accents', async () => {
    const statsData = {
      scope: 'REAL',
      totalEndpoints: 558,
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      avgResponseTimeMs: null,
    };

    // Render stats cards in light mode (Owner Panel)
    await act(async () => {
      root.render(
        <ApiExplorerStatsCards
          stats={statsData}
          scope="REAL"
          isLoading={false}
          isDark={false}
        />
      );
    });

    // Verify emerald active tab styling and white/light container classes
    const activeBtn = container.querySelector('button.bg-emerald-600');
    expect(activeBtn).not.toBeNull();
    expect(activeBtn?.textContent).toContain('Real Traffic');

    const card = container.querySelector('.bg-white');
    expect(card).not.toBeNull();
  });

  it('ResponseViewer wraps long unbroken tokens in both Pretty and Raw modes inside its container', async () => {
    const longTokenResponse = {
      status: 200,
      durationMs: 18,
      sizeBytes: 640,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' + 'a'.repeat(240),
        permissions: ['coupon.apply', 'org.create', 'org.suspend'],
      }),
      isError: false,
    };

    await act(async () => {
      root.render(<ResponseViewer response={longTokenResponse} isDark={false} />);
    });

    const prettyPre = container.querySelector('pre');
    expect(prettyPre).not.toBeNull();
    expect(prettyPre.className).toContain('whitespace-pre-wrap');
    expect(prettyPre.className).toContain('break-all');
    expect(prettyPre.className).toContain('w-full');
    expect(prettyPre.style.overflowWrap).toBe('anywhere');

    const rawTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.trim() === 'Raw'
    );
    await act(async () => {
      rawTab.click();
    });

    const rawPre = container.querySelector('pre');
    expect(rawPre).not.toBeNull();
    expect(rawPre.className).toContain('whitespace-pre-wrap');
    expect(rawPre.className).toContain('break-all');
    expect(rawPre.className).toContain('w-full');
    expect(rawPre.style.overflowWrap).toBe('anywhere');
  });
});
