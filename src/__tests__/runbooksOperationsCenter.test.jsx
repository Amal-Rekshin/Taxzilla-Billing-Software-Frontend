// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HelpDocumentationView from '../components/views/superadmin/HelpDocumentationView';
import {
  RUNBOOK_CATEGORIES,
  resolveRunbookPermissions,
} from '../components/views/superadmin/runbooks/runbookConstants';
import { printRunbookDocument } from '../components/views/superadmin/runbooks/runbookPdfExport';
import * as AuthContextModule from '../context/AuthContext';
import dummyRunbooks from '../data/dummyHelpArticles.json';
import api from '../services/api';

describe('Super Admin Runbooks & Docs: Application Operations Center', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.confirm = vi.fn(() => true);
  });

  const flush = () => new Promise((r) => setTimeout(r, 40));

  it('1. Implements all 11 application-only categories and zero technical/DevOps content in catalog', () => {
    expect(RUNBOOK_CATEGORIES.map((c) => c.id)).toEqual([
      'ORGANIZATION_MANAGEMENT',
      'USER_MANAGEMENT',
      'FIRM_BRANCH_MANAGEMENT',
      'SUBSCRIPTION_MANAGEMENT',
      'PAYMENTS_BILLING',
      'APPLICATION_FEATURES',
      'REPORTS_SHARING',
      'HELPDESK_SUPPORT',
      'COMMUNICATION',
      'ACCOUNT_MANAGEMENT',
      'AUDIT_OPERATIONS',
    ]);

    const allCategoriesPresent = new Set(dummyRunbooks.map((r) => r.category));
    RUNBOOK_CATEGORIES.forEach((c) => {
      expect(allCategoriesPresent.has(c.id)).toBe(true);
    });

    const serialized = JSON.stringify(dummyRunbooks).toLowerCase();
    const forbiddenTerms = [
      'pg_dump',
      'pg_restore',
      'psql',
      'postgresql',
      'spring boot',
      'http 503',
      'dockerfile',
      'kubernetes',
      '/api/super/',
      'sql query',
    ];
    forbiddenTerms.forEach((term) => {
      expect(serialized).not.toContain(term);
    });

    // All 18 structured runbook fields are represented across the catalog
    const sample = dummyRunbooks[0];
    expect(sample.title).toBeTruthy();
    expect(sample.referenceId).toBeTruthy();
    expect(sample.category).toBeTruthy();
    expect(sample.purpose).toBeTruthy();
    expect(sample.whenToUse).toBeTruthy();
    expect(sample.whoCanPerform).toBeTruthy();
    expect(sample.requiredPermissions).toBeTruthy();
    expect(sample.prerequisites).toBeTruthy();
    expect(sample.bodyMarkdown).toBeTruthy();
    expect(sample.expectedResult).toBeTruthy();
    expect(sample.importantWarnings).toBeTruthy();
    expect(sample.commonIssues).toBeTruthy();
    expect(sample.resolutionSteps).toBeTruthy();
    expect(sample.relatedModules).toBeTruthy();
    expect(sample.authorName).toBeTruthy();
    expect(sample.createdAt).toBeTruthy();
    expect(sample.updatedAt).toBeTruthy();
    expect(sample.status).toBeTruthy();
  });

  it('2. Renders Overview Dashboard with all 6 KPI cards and curated sections from stored runbooks', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'owner-1', role: 'OWNER', email: 'owner@example.com' },
    });
    api.super.help.listArticles = vi.fn().mockResolvedValue(dummyRunbooks);
    api.super.help.getDashboard = vi.fn().mockResolvedValue(null);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/help']}>
          <HelpDocumentationView />
        </MemoryRouter>
      );
    });
    await act(flush);

    expect(container.textContent).toContain('Total Runbooks');
    expect(container.textContent).toContain('Published Runbooks');
    expect(container.textContent).toContain('Draft Runbooks');
    expect(container.textContent).toContain('Application Categories');
    expect(container.textContent).toContain('Recently Updated');
    expect(container.textContent).toContain('Pending Reviews');
    expect(container.textContent).toContain('Recently Updated Procedures');
    expect(container.textContent).toContain('Frequently Used Runbooks');
    expect(container.textContent).toContain('Recently Added Workflows');
    expect(container.textContent).toContain('Procedures Requiring Review');

    root.unmount();
    container.remove();
  });

  it('3. Supports Category Navigation, Search, Filtering, Table Columns, and 18-Section Runbook Viewer', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'owner-1', role: 'OWNER', email: 'owner@example.com' },
    });
    api.super.help.listArticles = vi.fn().mockResolvedValue(dummyRunbooks);
    api.super.help.getDashboard = vi.fn().mockResolvedValue(null);
    api.super.help.recordView = vi.fn().mockResolvedValue(dummyRunbooks[0]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/help']}>
          <HelpDocumentationView />
        </MemoryRouter>
      );
    });
    await act(flush);

    const subTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.trim() === 'Subscription Management'
    );
    expect(subTab).toBeDefined();
    await act(async () => {
      subTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(flush);

    // Table headers from spec
    ['Reference ID', 'Runbook Title', 'Category', 'Application Module', 'Author', 'Last Updated', 'Version', 'Status', 'Actions'].forEach((col) => {
      expect(container.textContent).toContain(col);
    });
    expect(container.textContent).toContain('RB-SUB-001');
    expect(container.textContent).toContain('Purpose');
    expect(container.textContent).toContain('When to Use This Procedure');
    expect(container.textContent).toContain('Expected Result');
    expect(container.textContent).toContain('Important Warnings');
    expect(container.textContent).toContain('Resolution Instructions');

    // Search filter narrows down list
    const searchInput = container.querySelector('input[placeholder*="Search titles"]');
    expect(searchInput).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(searchInput, 'RB-SUB-002');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(flush);
    expect(container.textContent).toContain('RB-SUB-002');
    expect(container.textContent).not.toContain('RB-SUB-001');

    root.unmount();
    container.remove();
  });

  it('4. Role-based permissions isolate Super Admin scope while allowing Developer & Owner full control', () => {
    const devPerms = resolveRunbookPermissions({ id: 'd1', accountType: 'DEVELOPER' });
    const ownerPerms = resolveRunbookPermissions({ id: 'o1', accountType: 'OWNER' });
    const sa1Perms = resolveRunbookPermissions({ id: 'sa-1', accountType: 'SUPER_ADMIN' });
    const adminPerms = resolveRunbookPermissions({ id: 'ad-1', accountType: 'ADMIN' });

    const globalDoc = { slug: 'g1', scopeType: 'GLOBAL' };
    const sa1Doc = { slug: 's1', scopeType: 'SUPER_ADMIN', ownerSuperAdminId: 'sa-1' };
    const sa2Doc = { slug: 's2', scopeType: 'SUPER_ADMIN', ownerSuperAdminId: 'sa-2' };

    expect(devPerms.canApproveAndPublish).toBe(true);
    expect(devPerms.canEditRunbook(globalDoc)).toBe(true);
    expect(ownerPerms.canApproveAndPublish).toBe(true);
    expect(ownerPerms.canEditRunbook(sa1Doc)).toBe(true);

    expect(sa1Perms.canCreate).toBe(true);
    expect(sa1Perms.canApproveAndPublish).toBe(false);
    expect(sa1Perms.canEditRunbook(globalDoc)).toBe(false);
    expect(sa1Perms.canEditRunbook(sa1Doc)).toBe(true);
    expect(sa1Perms.canEditRunbook(sa2Doc)).toBe(false);

    expect(adminPerms.canCreate).toBe(false);
    expect(adminPerms.canEditRunbook(globalDoc)).toBe(false);
  });

  it('5. Print helper writes clean operational runbook HTML without technical scripts', () => {
    const written = [];
    const mockPopup = {
      document: {
        write: (html) => written.push(html),
        close: vi.fn(),
      },
      focus: vi.fn(),
      print: vi.fn(),
    };
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(mockPopup);

    printRunbookDocument(dummyRunbooks[0]);
    expect(openSpy).toHaveBeenCalled();
    expect(mockPopup.print).toHaveBeenCalled();
    expect(written[0]).toContain('Taxzilla Application Operations Knowledge Center');
    expect(written[0]).toContain(dummyRunbooks[0].referenceId);
  });

  it('6. Renders dark surface theme in Developer Portal (/developer/help) and light surface theme in Owner Panel (/owner/help)', async () => {
    api.super.help.listArticles = vi.fn().mockResolvedValue(dummyRunbooks);
    api.super.help.getDashboard = vi.fn().mockResolvedValue(null);

    // Developer Portal (/developer/help)
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'dev-1', role: 'DEVELOPER', accountType: 'DEVELOPER', email: 'dev@example.com' },
    });

    const devContainer = document.createElement('div');
    document.body.appendChild(devContainer);
    const devRoot = createRoot(devContainer);

    await act(async () => {
      devRoot.render(
        <MemoryRouter initialEntries={['/developer/help']}>
          <HelpDocumentationView />
        </MemoryRouter>
      );
    });
    await act(flush);

    const devHeader = devContainer.querySelector('[data-testid="page-section-header"]');
    expect(devHeader.className).toContain('bg-slate-900');
    expect(devContainer.querySelectorAll('.bg-white').length).toBe(0);

    // Switch to category tab and verify table + detail viewer also stay dark
    const subTab = Array.from(devContainer.querySelectorAll('button')).find((b) =>
      b.textContent.trim() === 'Subscription Management'
    );
    await act(async () => {
      subTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(flush);
    expect(devContainer.querySelectorAll('.bg-white').length).toBe(0);

    devRoot.unmount();
    devContainer.remove();

    // Owner Panel (/owner/help) remains light
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'owner-1', role: 'OWNER', accountType: 'OWNER', email: 'owner@example.com' },
    });

    const ownerContainer = document.createElement('div');
    document.body.appendChild(ownerContainer);
    const ownerRoot = createRoot(ownerContainer);

    await act(async () => {
      ownerRoot.render(
        <MemoryRouter initialEntries={['/owner/help']}>
          <HelpDocumentationView />
        </MemoryRouter>
      );
    });
    await act(flush);

    const ownerHeader = ownerContainer.querySelector('[data-testid="page-section-header"]');
    expect(ownerHeader.className).toContain('bg-white');
    expect(ownerContainer.querySelectorAll('.bg-white').length).toBeGreaterThan(0);

    ownerRoot.unmount();
    ownerContainer.remove();
  });
});
