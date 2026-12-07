// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import OwnerInvoiceTemplatesPreview from '../components/views/owner/OwnerInvoiceTemplatesPreview';
import OwnerPermissionTemplatesView from '../components/views/owner/OwnerPermissionTemplatesView';
import { PRESET_TEMPLATES } from '../templates/presets';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
  },
});

describe('Owner & Developer Panel - Template Section Preview', () => {
  it('renders Permission Templates directly without duplicating Invoice Templates Preview sub-tabs', () => {
    const ownerHtml = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/owner/templates']}>
          <OwnerPermissionTemplatesView />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(ownerHtml).toContain('Permission Templates');
    expect(ownerHtml).not.toContain('Invoice Templates Preview (8 Layouts)');

    const devHtml = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/developer/templates']}>
          <OwnerPermissionTemplatesView />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(devHtml).toContain('Permission Templates');
    expect(devHtml).not.toContain('Invoice Templates Preview (8 Layouts)');
  });

  it('renders Invoice Templates Preview when active or opened with ?tab=invoices in Owner Panel', () => {
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/owner/templates?tab=invoices']}>
          <OwnerPermissionTemplatesView />
        </MemoryRouter>
      </QueryClientProvider>
    );

    // Verify Invoice Templates Preview content
    expect(html).toContain('Invoice Templates Preview &amp; Verification');
    expect(html).toContain('Select Preset');
    expect(html).toContain('System Presets');
    expect(html).toContain('Intra-state (CGST + SGST)');
    expect(html).toContain('Inter-state (IGST)');
    expect(html).toContain('Print Test');
  });

  it('renders OwnerInvoiceTemplatesPreview directly with all 8 presets and live renderer in Developer Portal', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/developer/invoice-templates']}>
        <OwnerInvoiceTemplatesPreview isDev={true} />
      </MemoryRouter>
    );

    // Verify dark styling applied for Developer Portal
    expect(html).toContain('bg-slate-900');
    expect(html).toContain('Invoice Templates Preview &amp; Verification');

    // Verify all 8 presets are listed
    PRESET_TEMPLATES.forEach((preset) => {
      expect(html).toContain(preset.name);
    });

    // Verify live invoice renderer output
    expect(html).toContain('universal-invoice-renderer');
    expect(html).toContain('Taxzilla Accounts Solutions');
  });

  it('verifies paper geometry and font override controls are present in the inspector sidebar', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/owner/invoice-templates']}>
        <OwnerInvoiceTemplatesPreview isDev={false} />
      </MemoryRouter>
    );

    expect(html).toContain('Paper Geometry:');
    expect(html).toContain('A4');
    expect(html).toContain('A5');
    expect(html).toContain('THERMAL_80MM');
    expect(html).toContain('THERMAL_58MM');

    expect(html).toContain('Typography Font:');
    expect(html).toContain('Inter');
    expect(html).toContain('Roboto');
    expect(html).toContain('Lato');
    expect(html).toContain('Montserrat');
    expect(html).toContain('Open Sans');
  });
});
