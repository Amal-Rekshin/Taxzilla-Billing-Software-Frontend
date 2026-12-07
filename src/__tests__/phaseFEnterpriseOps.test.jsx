// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DatabaseBackupsView from '../components/views/superadmin/DatabaseBackupsView';
import GlobalAuditLogsView from '../components/views/superadmin/GlobalAuditLogsView';
import HelpDocumentationView from '../components/views/superadmin/HelpDocumentationView';
import PlatformAnalyticsView from '../components/views/superadmin/PlatformAnalyticsView';
import SystemMonitoringView from '../components/views/superadmin/SystemMonitoringView';
import api from '../services/api';

// Mock AuthContext
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'super-1', name: 'Super Admin', email: 'super@taxzilla.com', accountType: 'SUPER_ADMIN' },
    isAdmin: true,
    isSuperAdmin: true,
    hasMenuAccess: () => true,
  }),
}));

describe('Phase F Enterprise Operations & Insights Frontend Verification', () => {

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. API client contains all Phase F endpoints for Analytics, System, Backups, Export, and Help', () => {
    // Analytics
    expect(api.super.analytics).toBeDefined();
    expect(typeof api.super.analytics.getSummary).toBe('function');
    expect(typeof api.super.analytics.getReport).toBe('function');
    expect(typeof api.super.analytics.exportReport).toBe('function');

    // System Monitoring
    expect(api.super.system).toBeDefined();
    expect(typeof api.super.system.getHealth).toBe('function');
    expect(typeof api.super.system.getMetrics).toBe('function');
    expect(typeof api.super.system.getJobs).toBe('function');

    // Backups
    expect(api.super.backups).toBeDefined();
    expect(typeof api.super.backups.list).toBe('function');
    expect(typeof api.super.backups.run).toBe('function');

    // Data Export
    expect(api.super.export).toBeDefined();
    expect(typeof api.super.export.request).toBe('function');
    expect(typeof api.super.export.getStatus).toBe('function');
    expect(typeof api.super.export.download).toBe('function');

    // Help & Runbooks
    expect(api.super.help).toBeDefined();
    expect(typeof api.super.help.listArticles).toBe('function');
    expect(typeof api.super.help.getArticle).toBe('function');
    expect(typeof api.super.help.createArticle).toBe('function');
    expect(typeof api.super.help.updateArticle).toBe('function');
    expect(typeof api.super.help.deleteArticle).toBe('function');
  });

  it('2. PlatformAnalyticsView renders summary tiles, report navigation, date filters, and export buttons', () => {
    const html = renderToString(
      <MemoryRouter>
        <PlatformAnalyticsView />
      </MemoryRouter>
    );

    // Header & actions
    expect(html).toContain('Platform Analytics');
    expect(html).toContain('Reports &amp; Insights');
    expect(html).toContain('Export CSV');
    expect(html).toContain('Export Excel');

    // Summary KPIs
    expect(html).toContain('Total Admins');
    expect(html).toContain('Active Admins');
    expect(html).toContain('Expiring in 14d');
    expect(html).toContain('Inactive (30d)');
    expect(html).toContain('Total Users');
    expect(html).toContain('Total Firms');
    expect(html).toContain('Invoices (30d)');

    // Report tabs
    expect(html).toContain('Admin Growth');
    expect(html).toContain('User Growth');
    expect(html).toContain('Firm Growth');
    expect(html).toContain('Account Status');
    expect(html).toContain('Active vs Inactive');
    expect(html).toContain('Validity Horizons');
    expect(html).toContain('Module Activity');
    expect(html).toContain('Invoices &amp; Sales');
  });

  it('3. SystemMonitoringView renders 8 health cards, metrics strip, and job executions table', () => {
    const html = renderToString(
      <MemoryRouter>
        <SystemMonitoringView />
      </MemoryRouter>
    );

    expect(html).toContain('System Monitoring &amp; Health');
    expect(html).toContain('Auto-refresh');

    // 8 Subsystem Health Cards
    expect(html).toContain('Core API Server');
    expect(html).toContain('PostgreSQL Database');
    expect(html).toContain('Scheduled Jobs');
    expect(html).toContain('Email Delivery Outbox');
    expect(html).toContain('Audit Log Queue');
    expect(html).toContain('File Storage System');
    expect(html).toContain('Database Backup Freshness');
    expect(html).toContain('KPI &amp; Summary Freshness');

    // Job executions table
    expect(html).toContain('Scheduled Job Executions');
    expect(html).toContain('Job Name');
    expect(html).toContain('Status');
    expect(html).toContain('Duration');
  });

  it('4. DatabaseBackupsView renders backup history, backup action, and retention notice', () => {
    const html = renderToString(
      <MemoryRouter>
        <DatabaseBackupsView />
      </MemoryRouter>
    );

    expect(html).toContain('Database Backups &amp; Disaster Recovery');
    expect(html).toContain('Run Backup Now');
    expect(html).toContain('Automatic Backup Policy &amp; Retention');
    expect(html).toContain('02:00 IST');
    expect(html).toContain('30 days');
    expect(html).toContain('View Restore Runbook');
  });

  it('5. HelpDocumentationView renders application operations dashboard, category tabs, and runbook workflow', () => {
    const html = renderToString(
      <MemoryRouter>
        <HelpDocumentationView />
      </MemoryRouter>
    );

    expect(html).toContain('Application Operations Runbooks &amp; Docs');
    expect(html).toContain('Super Admin Runbooks');
    expect(html).toContain('Overview');
    expect(html).toContain('All Runbooks');
    expect(html).toContain('Organization Management');
    expect(html).toContain('User Management');
    expect(html).toContain('Subscription Management');
    expect(html).toContain('Archive');
    expect(html).toContain('Create Runbook');
    expect(html).toContain('Total Runbooks');
  });

  it('6. GlobalAuditLogsView renders Immutable Audit Trail and audit/security clients are present', () => {
    expect(api.super.auditLogs).toBeDefined();
    expect(typeof api.super.auditLogs.list).toBe('function');
    expect(typeof api.super.auditLogs.export).toBe('function');
    expect(typeof api.audit.list).toBe('function');
    expect(typeof api.security.loginHistory).toBe('function');
    expect(typeof api.security.events).toBe('function');

    const html = renderToString(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <GlobalAuditLogsView />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(html).toContain('Audit Trail &amp; Security Monitoring');
    expect(html).toContain('Immutable append-only audit trail');
    expect(html).toContain('Export CSV');
    expect(html).toContain('All Results');
  });
});
