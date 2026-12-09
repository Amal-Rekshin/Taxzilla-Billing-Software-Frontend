// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerInvoiceTemplatesPreview from '../components/views/owner/OwnerInvoiceTemplatesPreview';
import OwnerPermissionTemplatesView from '../components/views/owner/OwnerPermissionTemplatesView';
import api, { authStore } from '../services/api';
import { clearPrintBundleCache } from '../utils/printConfigurationResolver';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
  },
});

describe('Owner & Developer Panel - Invoice Preview & Print Defaults', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    clearPrintBundleCache();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      if (root) root.unmount();
    });
    container?.remove();
    vi.restoreAllMocks();
    clearPrintBundleCache();
  });

  it('renders Permission Templates directly without duplicating Invoice Templates Preview sub-tabs', () => {
    const ownerHtml = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/owner/templates']}>
          <OwnerPermissionTemplatesView />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(ownerHtml).toContain('Permission Templates');
    expect(ownerHtml).not.toContain('Invoice Preview &amp; Firm Print Defaults');

    const devHtml = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/developer/templates']}>
          <OwnerPermissionTemplatesView />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(devHtml).toContain('Permission Templates');
    expect(devHtml).not.toContain('Invoice Preview &amp; Platform Print Defaults');
  });

  it('renders Owner PrintSettingsTab with PrintSections and Live Preview when opened with ?tab=invoices in Owner Panel', () => {
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/owner/templates?tab=invoices']}>
          <OwnerPermissionTemplatesView />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(html).toContain('Invoice Preview &amp; Firm Print Defaults');
    expect(html).toContain('Owner Default (All My Firms)');
    expect(html).toContain('Reset Firm Default');
    expect(html).toContain('Default Document Formats &amp; Standards');
    expect(html).toContain('Live Preview:');
    expect(html).toContain('Download PDF');
    expect(html).toContain('Test Print');
    expect(html).toContain('Save Settings');
  });

  it('renders Developer Platform PrintSettingsTab with dark header, PrintSections, and Live Preview in Developer Portal', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/developer/invoice-templates']}>
        <OwnerInvoiceTemplatesPreview isDev={true} />
      </MemoryRouter>
    );

    expect(html).toContain('bg-slate-900');
    expect(html).toContain('Invoice Preview &amp; Platform Print Defaults');
    expect(html).toContain('Platform Default (Developer)');
    expect(html).toContain('Reset Platform Default');
    expect(html).toContain('REGULAR PRINTER');
    expect(html).toContain('THERMAL PRINTER');
    expect(html).toContain('Global Defaults');
    expect(html).toContain('Document Override');
    expect(html).toContain('Live Preview:');
    expect(html).toContain('document-pages');
  });

  it('allows Developer to edit PrintSections and save platform defaults from Invoice Preview page', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('dev-token');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'dev-1', accountType: 'DEVELOPER', role: 'ROLE_DEVELOPER' });
    vi.spyOn(api.printSettings.developer, 'getBundle').mockResolvedValue({
      scope: 'PLATFORM',
      regular: { global: { paperSize: 'A4' }, overrides: {} },
      thermal: {},
      inheritedRegular: { global: {}, overrides: {} },
      inheritedThermal: {},
      sources: { global: 'PLATFORM' },
    });
    const saveSpy = vi.spyOn(api.printSettings.developer, 'saveBulk').mockResolvedValue({
      bundle: {
        scope: 'PLATFORM',
        regular: { global: { paperSize: 'Letter' }, overrides: {} },
        thermal: {},
        inheritedRegular: { global: {}, overrides: {} },
        inheritedThermal: {},
        sources: { global: 'PLATFORM' },
      },
    });

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/developer/invoice-templates']}>
          <OwnerInvoiceTemplatesPreview isDev={true} />
        </MemoryRouter>
      );
    });

    const paperSelect = Array.from(container.querySelectorAll('select')).find((s) =>
      Array.from(s.options).some((o) => o.value === 'Letter')
    );
    expect(paperSelect).toBeDefined();

    await act(async () => {
      paperSelect.value = 'Letter';
      paperSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Save Settings')
    );
    expect(saveBtn).toBeDefined();
    expect(saveBtn.disabled).toBe(false);

    await act(async () => {
      saveBtn.click();
    });

    expect(saveSpy).toHaveBeenCalledTimes(1);
    const payload = saveSpy.mock.calls[0][0];
    expect(JSON.parse(payload.global.configJson).paperSize).toBe('Letter');
  });

  it('allows Owner to manage firm/owner defaults and save from Owner Invoice Preview page', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('owner-token');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'owner-1', accountType: 'OWNER', role: 'ROLE_OWNER' });
    vi.spyOn(api.printSettings.owner, 'getFirms').mockResolvedValue([
      { id: 'firm-1', name: 'Alpha Corp', organizationName: 'Org A', hasFirmOverride: false },
    ]);
    vi.spyOn(api.printSettings.owner, 'getBundle').mockResolvedValue({
      scope: 'OWNER',
      regular: { global: { paperSize: 'A4' }, overrides: {} },
      thermal: {},
      inheritedRegular: { global: { paperSize: 'A4' }, overrides: {} },
      inheritedThermal: {},
      sources: { global: 'PLATFORM' },
    });
    const saveSpy = vi.spyOn(api.printSettings.owner, 'saveBulk').mockResolvedValue({
      bundle: {
        scope: 'OWNER',
        regular: { global: { paperSize: 'A5' }, overrides: {} },
        thermal: {},
        inheritedRegular: { global: { paperSize: 'A4' }, overrides: {} },
        inheritedThermal: {},
        sources: { global: 'OWNER' },
      },
    });

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/invoice-templates']}>
          <OwnerInvoiceTemplatesPreview isDev={false} />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Alpha Corp');
    expect(container.textContent).toContain('Owner Default (All My Firms)');

    const paperSelect = Array.from(container.querySelectorAll('select')).find((s) =>
      Array.from(s.options).some((o) => o.value === 'A5')
    );
    expect(paperSelect).toBeDefined();

    await act(async () => {
      paperSelect.value = 'A5';
      paperSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Save Settings')
    );
    expect(saveBtn.disabled).toBe(false);

    await act(async () => {
      saveBtn.click();
    });

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(saveSpy.mock.calls[0][0].global.configJson).paperSize).toBe('A5');
  });
});
