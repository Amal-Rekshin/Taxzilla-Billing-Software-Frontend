// @vitest-environment jsdom
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminReportsView from '../components/views/admin-console/AdminReportsView';
import CustomerSupportView from '../components/views/superadmin/CustomerSupportView';
import UserReportsView from '../components/views/support/UserReportsView';
import api from '../services/api';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'test-user-1', name: 'John Doe', email: 'john@example.com', organizationName: 'Taxzilla Firm' },
    isAdmin: false,
    isSuperAdmin: false,
    isAuthenticated: true,
  }),
}));

describe('Role-Based Reporting System (Frontend)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. API client contains hierarchical reports, adminReports, and superAdminReports endpoints', () => {
    expect(api.reports).toBeDefined();
    expect(typeof api.reports.create).toBe('function');
    expect(typeof api.reports.myReports).toBe('function');
    expect(typeof api.reports.getById).toBe('function');
    expect(typeof api.reports.addResponse).toBe('function');

    expect(api.adminReports).toBeDefined();
    expect(typeof api.adminReports.list).toBe('function');
    expect(typeof api.adminReports.getById).toBe('function');
    expect(typeof api.adminReports.updateStatus).toBe('function');
    expect(typeof api.adminReports.addResponse).toBe('function');
    expect(typeof api.adminReports.submitEscalation).toBe('function');
    expect(typeof api.adminReports.myEscalations).toBe('function');

    expect(api.superAdminReports).toBeDefined();
    expect(typeof api.superAdminReports.list).toBe('function');
    expect(typeof api.superAdminReports.getById).toBe('function');
    expect(typeof api.superAdminReports.updateStatus).toBe('function');
    expect(typeof api.superAdminReports.addResponse).toBe('function');
  });

  it('2. UserReportsView renders banner, submit button, and filter controls', () => {
    const html = renderToString(
      <MemoryRouter>
        <UserReportsView />
      </MemoryRouter>
    );

    expect(html).toContain('Issue Reports &amp; Help Desk');
    expect(html).toContain('Submit New Report');
    expect(html).toContain('All Statuses');
    expect(html).toContain('All Categories');
  });

  it('3. AdminReportsView renders organization level tabs and escalation button', () => {
    const html = renderToString(
      <MemoryRouter>
        <AdminReportsView />
      </MemoryRouter>
    );

    expect(html).toContain('Organization Reports &amp; Issues');
    expect(html).toContain('Report to Super Admin');
    expect(html).toContain('User Reports (Organization Level)');
    expect(html).toContain('My Escalations to Super Admin');
  });

  it('4. Super Admin Support Desk replaces legacy platform reports', () => {
    const html = renderToString(
      <MemoryRouter>
        <CustomerSupportView />
      </MemoryRouter>
    );

    expect(html).toContain('Customer Support Desk');
    expect(html).toContain('Open');
    expect(html).toContain('In Progress');
    expect(html).toContain('Resolved');
  });
});
