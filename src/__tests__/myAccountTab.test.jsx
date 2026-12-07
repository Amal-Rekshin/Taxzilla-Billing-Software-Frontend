import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MyAccountTab from '../components/views/admin-console/MyAccountTab';
import * as AuthContext from '../context/AuthContext';

describe('MyAccountTab Component', () => {
  const mockUser = {
    id: 'user-123',
    name: 'Rekshin',
    email: 'amalrekshin@gmail.com',
    phone: '9876543210',
    role: 'ADMIN',
  };

  const mockOrg = {
    id: 'org-123',
    name: 'Rekx Tech',
    orgCode: 'ORG-0004',
    maxUsers: 50,
    maxFirms: 10,
    validUntil: '11/11/2026',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: mockUser,
      organization: mockOrg,
      refreshMe: vi.fn(),
    });
  });

  it('renders hero profile banner, organization details, and account info', () => {
    const html = renderToString(<MyAccountTab />);

    // User name and badges
    expect(html).toContain('Rekshin');
    expect(html).toContain('Tenant Admin');
    expect(html).toContain('Active');
    expect(html).toContain('amalrekshin@gmail.com');
    expect(html).toContain('9876543210');

    // Organization details
    expect(html).toContain('Rekx Tech');
    expect(html).toContain('ORG-0004');
    expect(html).toContain('50 Seats');
    // Firm limits were removed: the account shows unlimited firms even if the old org value was 10.
    expect(html).toContain('Unlimited');
    expect(html).not.toContain('10 Firms');
    expect(html).toContain('11/11/2026');
  });

  it('renders password security and requirements checklist', () => {
    const html = renderToString(<MyAccountTab />);

    expect(html).toContain('Change Admin Password');
    expect(html).toContain('Min 10 characters');
    expect(html).toContain('Uppercase (A-Z)');
    expect(html).toContain('Lowercase (a-z)');
    expect(html).toContain('Number (0-9)');
    expect(html).toContain('Special character (@$!%*?&amp;)');
    expect(html).toContain('Passwords match');
    expect(html).toContain('Session &amp; Device Security');
  });
});
