// @vitest-environment jsdom
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CustomerSupportView from '../components/views/superadmin/CustomerSupportView';
import api from '../services/api';

// Mock AuthContext
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', name: 'John Doe', email: 'john@example.com', accountType: 'ADMIN' },
    isAdmin: true,
    isSuperAdmin: true,
    hasMenuAccess: (key) => true,
  }),
}));

describe('Support Tickets Verification', () => {

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. API client contains all endpoints for Support and Super Admin Support', () => {
    // Business app support API
    expect(api.support).toBeDefined();
    expect(api.support.tickets).toBeDefined();
    expect(typeof api.support.tickets.list).toBe('function');
    expect(typeof api.support.tickets.get).toBe('function');
    expect(typeof api.support.tickets.create).toBe('function');
    expect(typeof api.support.tickets.addMessage).toBe('function');
    expect(typeof api.support.tickets.downloadAttachment).toBe('function');

    // Super Admin tickets API
    expect(api.super).toBeDefined();
    expect(api.super.tickets).toBeDefined();
    expect(typeof api.super.tickets.list).toBe('function');
    expect(typeof api.super.tickets.stats).toBe('function');
    expect(typeof api.super.tickets.get).toBe('function');
    expect(typeof api.super.tickets.update).toBe('function');
    expect(typeof api.super.tickets.assignMe).toBe('function');
    expect(typeof api.super.tickets.addMessage).toBe('function');
    expect(typeof api.super.tickets.downloadAttachment).toBe('function');
  });

  it('2. CustomerSupportView renders SLA & stats strip, filter bars, and table structure', () => {
    const html = renderToString(
      <MemoryRouter>
        <CustomerSupportView />
      </MemoryRouter>
    );

    expect(html).toContain('Customer Support Desk');
    expect(html).toContain('Super Admin');
    expect(html).toContain('Open');
    expect(html).toContain('In Progress');
    expect(html).toContain('Waiting on Cust.');
    expect(html).toContain('Resolved');
    expect(html).toContain('Unassigned');
    expect(html).toContain('SLA Overdue');
    expect(html).toContain('Overdue Only');
    expect(html).toContain('Unassigned Only');
    expect(html).toContain('Priority:');
    expect(html).toContain('Category:');
  });
});

