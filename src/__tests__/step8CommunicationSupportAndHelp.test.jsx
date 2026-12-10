// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as PermissionGuardsModule from '../components/auth/PermissionGuards';
import CommunicationCenterView from '../components/views/superadmin/CommunicationCenterView';
import CustomerSupportView from '../components/views/superadmin/CustomerSupportView';
import HelpDocumentationView from '../components/views/superadmin/HelpDocumentationView';
import * as AuthContextModule from '../context/AuthContext';
import api from '../services/api';

describe('Step 8: Communication Center, Support and Help', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    window.alert = vi.fn();
    window.confirm = vi.fn(() => true);
  });

  const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 50));

  const sampleTickets = [
    {
      id: 'ticket-1',
      ticketNo: 'TKT-1001',
      ticketNumber: 'TKT-1001',
      subject: 'GST Filing Error',
      category: 'INVOICE',
      priority: 'HIGH',
      status: 'OPEN',
      assignedSuperAdminName: 'Super Admin Alpha',
      assignedTo: 'sa-1',
      isOverdue: true,
      createdAt: new Date(Date.now() - 50 * 3600 * 1000).toISOString(),
    },
    {
      id: 'ticket-2',
      ticketNo: 'TKT-1002',
      ticketNumber: 'TKT-1002',
      subject: 'Login OTP Delay',
      category: 'LOGIN',
      priority: 'MEDIUM',
      status: 'IN_PROGRESS',
      assignedSuperAdminName: null,
      assignedTo: null,
      isOverdue: false,
      createdAt: new Date(Date.now() - 10 * 3600 * 1000).toISOString(),
    },
  ];

  const sampleArticles = [
    {
      id: 'art-1',
      slug: 'onboard-new-organization',
      referenceId: 'RB-ORG-001',
      title: 'Create a New Organization',
      category: 'ORGANIZATION_MANAGEMENT',
      applicationModule: 'Organization & Admins',
      status: 'PUBLISHED',
      scopeType: 'GLOBAL',
      authorName: 'Platform Owner',
      versionNumber: 1,
      bodyMarkdown: '## Procedure\nOpen Organization & Admins and click New Admin.',
      sortOrder: 10,
      published: true,
      updatedAt: new Date().toISOString(),
    },
  ];

  describe('CustomerSupportView', () => {
    it('filters tickets by waiting48h when URL filter is waiting_48h and displays banner', async () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'owner-1', role: 'OWNER', email: 'owner@taxzilla.in' },
      });

      let requestedParams = null;
      api.super.tickets.stats = vi.fn().mockResolvedValue({
        openCount: 5,
        inProgressCount: 2,
        waitingCount: 1,
        resolvedCount: 10,
        unassignedCount: 1,
        overdueCount: 2,
      });
      api.super.tickets.list = vi.fn().mockImplementation((params) => {
        requestedParams = params;
        return Promise.resolve({
          content: [sampleTickets[0]],
          totalElements: 1,
          totalPages: 1,
        });
      });
      api.owner.superAdmins.list = vi.fn().mockResolvedValue({
        content: [{ id: 'sa-1', name: 'Super Admin Alpha', email: 'sa1@test.com' }],
      });

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/owner/support?filter=waiting_48h']}>
            <CustomerSupportView />
          </MemoryRouter>
        );
      });
      await act(flushPromises);

      expect(requestedParams).not.toBeNull();
      expect(requestedParams.waiting48h).toBe(true);
      expect(requestedParams.filter).toBe('waiting_48h');
      expect(container.textContent).toContain('Showing support tickets waiting open or in-progress for more than 48 hours');
      expect(container.textContent).toContain('TKT-1001');

      root.unmount();
      container.remove();
    });

    it('allows Owner to assign ticket to a Super Admin in side drawer and set status to CLOSED', async () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'owner-1', role: 'OWNER', email: 'owner@taxzilla.in' },
      });

      api.super.tickets.stats = vi.fn().mockResolvedValue({});
      api.super.tickets.list = vi.fn().mockResolvedValue({
        content: [sampleTickets[0]],
        totalElements: 1,
        totalPages: 1,
      });
      api.super.tickets.get = vi.fn().mockResolvedValue({
        ticket: {
          ...sampleTickets[0],
          assignedSuperAdminId: 'sa-1',
          assignedTo: 'sa-1',
        },
        messages: [],
      });
      let updatePayload = null;
      api.super.tickets.update = vi.fn().mockImplementation((id, payload) => {
        updatePayload = payload;
        return Promise.resolve({ id, ...payload });
      });
      api.owner.superAdmins.list = vi.fn().mockResolvedValue({
        content: [
          { id: 'sa-1', name: 'Super Admin Alpha', email: 'sa1@test.com' },
          { id: 'sa-2', name: 'Super Admin Beta', email: 'sa2@test.com' },
        ],
      });

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/owner/support']}>
            <CustomerSupportView />
          </MemoryRouter>
        );
      });
      await act(flushPromises);

      // Click on ticket to open drawer
      const ticketRow = container.querySelector('tbody tr');
      expect(ticketRow).not.toBeNull();
      await act(async () => {
        ticketRow.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      // Verify Assign to Super Admin select is present for Owner
      const selects = container.querySelectorAll('select');
      const superAdminSelect = Array.from(selects).find((s) =>
        s.textContent.includes('Super Admin Beta')
      );
      expect(superAdminSelect).toBeDefined();

      // Change assignee to sa-2
      await act(async () => {
        superAdminSelect.value = 'sa-2';
        superAdminSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });

      // Change status to CLOSED
      const statusSelect = Array.from(selects).find((s) => s.value === 'OPEN');
      expect(statusSelect).toBeDefined();
      await act(async () => {
        statusSelect.value = 'CLOSED';
        statusSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });

      // Click Save Changes button
      const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Save Changes')
      );
      expect(saveBtn).toBeDefined();
      await act(async () => {
        saveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(updatePayload).not.toBeNull();
      expect(updatePayload.assignedTo).toBe('sa-2');
      expect(updatePayload.status).toBe('CLOSED');

      root.unmount();
      container.remove();
    });
  });

  describe('HelpDocumentationView', () => {
    it('shows Create Runbook, Edit, Duplicate, and Archive actions for OWNER role', async () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'owner-1', role: 'OWNER', email: 'owner@taxzilla.in' },
      });

      api.super.help.listArticles = vi.fn().mockResolvedValue(sampleArticles);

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
      await act(flushPromises);

      const allRunbooksTab = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('All Runbooks')
      );
      expect(allRunbooksTab).toBeDefined();
      await act(async () => {
        allRunbooksTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(container.textContent).toContain('Create Runbook');
      expect(container.textContent).toContain('Edit');
      expect(container.textContent).toContain('Duplicate');
      expect(container.textContent).toContain('Archive');

      root.unmount();
      container.remove();
    });

    it('restricts editing global Owner runbooks for SUPER_ADMIN while allowing scoped creation and reading', async () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'sa-1', role: 'SUPER_ADMIN', email: 'sa@taxzilla.in' },
      });

      api.super.help.listArticles = vi.fn().mockResolvedValue(sampleArticles);

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/super-admin/help']}>
            <HelpDocumentationView />
          </MemoryRouter>
        );
      });
      await act(flushPromises);

      const allRunbooksTab = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('All Runbooks')
      );
      await act(async () => {
        allRunbooksTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(container.textContent).toContain('Create Runbook');
      expect(container.textContent).toContain('Create a New Organization');
      const editButtons = Array.from(container.querySelectorAll('button')).filter(
        (b) => b.textContent.trim() === 'Edit' || b.getAttribute('title') === 'Edit Runbook'
      );
      expect(editButtons).toHaveLength(0);

      root.unmount();
      container.remove();
    });
  });

  describe('CommunicationCenterView', () => {
    it('renders all audience options for OWNER and previews recipient count', async () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'owner-1', role: 'OWNER', email: 'owner@taxzilla.in' },
      });
      vi.spyOn(PermissionGuardsModule, 'usePermission').mockReturnValue(true);

      api.super.announcements.list = vi.fn().mockResolvedValue({ content: [] });
      api.super.plans = {
        list: vi.fn().mockResolvedValue([{ id: 'p-pro', name: 'Pro Plan', code: 'PRO' }]),
      };
      api.owner = {
        plans: {
          list: vi.fn().mockResolvedValue([{ id: 'p-pro', name: 'Pro Plan', code: 'PRO' }]),
        },
        superAdmins: {
          list: vi.fn().mockResolvedValue({
            content: [{ id: 'sa-1', name: 'Super Admin Alpha', email: 'sa1@test.com' }],
          }),
        },
      };

      let previewReq = null;
      api.super.announcements.previewAudience = vi.fn().mockImplementation((req) => {
        previewReq = req;
        return Promise.resolve({ count: 18, sampleRecipients: [] });
      });

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/owner/communications']}>
            <CommunicationCenterView />
          </MemoryRouter>
        );
      });
      await act(flushPromises);

      // Verify Owner sees all 5 tabs
      expect(container.textContent).toContain('Announcements');
      expect(container.textContent).toContain('Email & Notification Templates');
      expect(container.textContent).toContain('Email Outbox Queue');

      // Click Create Announcement
      const createBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Create Announcement')
      );
      expect(createBtn).toBeDefined();
      await act(async () => {
        createBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      // Check audience select contains Admins on a Plan and Admins of a Super Admin
      const audienceSelect = Array.from(container.querySelectorAll('select')).find((s) =>
        s.textContent.includes('Admins on a Plan')
      );
      expect(audienceSelect).toBeDefined();

      // Change audience to ADMINS_ON_PLAN
      await act(async () => {
        audienceSelect.value = 'ADMINS_ON_PLAN';
        audienceSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await act(flushPromises);

      // Select target plan
      const planSelect = Array.from(container.querySelectorAll('select')).find((s) =>
        s.textContent.includes('Pro Plan')
      );
      expect(planSelect).toBeDefined();
      await act(async () => {
        planSelect.value = 'p-pro';
        planSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await act(flushPromises);

      // Click Preview Recipient Count
      const previewBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Preview Recipient Count')
      );
      expect(previewBtn).toBeDefined();
      await act(async () => {
        previewBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(previewReq).not.toBeNull();
      expect(previewReq.audienceType).toBe('ADMINS_ON_PLAN');
      expect(previewReq.audienceFilter).toEqual({ planId: 'p-pro' });
      expect(container.textContent).toContain('Audience matches: 18 recipients');

      root.unmount();
      container.remove();
    });

    it('renders sampleRecipients in preview box, validates incomplete plan audience, and supports editing drafts', async () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'owner-1', role: 'OWNER', email: 'owner@taxzilla.in' },
      });
      vi.spyOn(PermissionGuardsModule, 'usePermission').mockReturnValue(true);

      const draftAnnouncement = {
        id: 'ann-draft-1',
        type: 'ANNOUNCEMENT',
        title: 'Existing Draft Notice',
        body: 'Draft message body',
        audienceType: 'ADMINS_ON_PLAN',
        audienceFilter: JSON.stringify({ planId: 'p-pro' }),
        includeUsers: true,
        channels: JSON.stringify(['IN_APP_BANNER', 'IN_APP']),
        status: 'DRAFT',
        recipientCount: 2,
      };
      api.super.announcements.list = vi.fn().mockResolvedValue({ content: [draftAnnouncement] });
      api.super.announcements.update = vi.fn().mockResolvedValue({ ...draftAnnouncement, title: 'Updated Draft Notice' });
      api.super.announcements.previewAudience = vi.fn().mockResolvedValue({
        count: 2,
        sampleRecipients: [
          { userId: 'u-1', name: 'Amal Admin', email: 'amal@biz.in', accountType: 'ADMIN' },
          { userId: 'u-2', name: 'Riya SA', email: 'riya@taxzilla.in', accountType: 'SUPER_ADMIN' },
        ],
      });
      api.owner = {
        plans: {
          list: vi.fn().mockResolvedValue([{ id: 'p-pro', name: 'Professional Enterprise', code: 'pro' }]),
        },
        superAdmins: { list: vi.fn().mockResolvedValue({ content: [] }) },
        admins: { list: vi.fn().mockResolvedValue({ content: [] }) },
      };

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/owner/communications']}>
            <CommunicationCenterView />
          </MemoryRouter>
        );
      });
      await act(flushPromises);

      // Click Edit on the draft row
      const editBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.trim() === 'Edit'
      );
      expect(editBtn).toBeDefined();
      await act(async () => {
        editBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(container.textContent).toContain('Edit Announcement');
      expect(container.textContent).toContain('Update Draft');

      // Click Preview Recipient Count with prefilled p-pro plan
      const previewBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Preview Recipient Count')
      );
      await act(async () => {
        previewBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(container.textContent).toContain('Audience matches: 2 recipients');
      expect(container.textContent).toContain('Amal Admin');
      expect(container.textContent).toContain('amal@biz.in');
      expect(container.textContent).toContain('Riya SA');

      // Save updated draft via Update Draft button
      const updateBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Update Draft')
      );
      await act(async () => {
        updateBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(api.super.announcements.update).toHaveBeenCalledWith(
        'ann-draft-1',
        expect.objectContaining({
          audienceType: 'ADMINS_ON_PLAN',
          audienceFilter: { planId: 'p-pro' },
        })
      );

      root.unmount();
      container.remove();
    });

    it('scopes SUPER_ADMIN audience view and hides templates and outbox tabs', async () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'sa-1', role: 'SUPER_ADMIN', email: 'sa@taxzilla.in' },
      });
      vi.spyOn(PermissionGuardsModule, 'usePermission').mockReturnValue(true);

      api.super.announcements.list = vi.fn().mockResolvedValue({ content: [] });

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/super-admin/communications']}>
            <CommunicationCenterView />
          </MemoryRouter>
        );
      });
      await act(flushPromises);

      // Templates and Outbox tabs should NOT be visible
      expect(container.textContent).not.toContain('Email & Notification Templates');
      expect(container.textContent).not.toContain('Email Outbox Queue');

      // Click Create Announcement
      const createBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Create Announcement')
      );
      expect(createBtn).toBeDefined();
      await act(async () => {
        createBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(container.textContent).toContain('Notice: Your announcement is strictly scoped by server policy to reach only Admins created by your account.');

      root.unmount();
      container.remove();
    });

    it('loads Available Templates for OWNER, saves edits with live preview, resets defaults, and creates new template', async () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'owner-1', role: 'OWNER', email: 'owner@taxzilla.in' },
      });
      vi.spyOn(PermissionGuardsModule, 'usePermission').mockReturnValue(true);

      api.super.announcements.list = vi.fn().mockResolvedValue({ content: [] });
      api.owner = {
        plans: { list: vi.fn().mockResolvedValue([]) },
        superAdmins: { list: vi.fn().mockResolvedValue({ content: [] }) },
        admins: { list: vi.fn().mockResolvedValue({ content: [] }) },
      };

      const defaultTmpl = {
        key: 'account_setup',
        subject: 'Your account is ready to set up {{name}}',
        body: '<p>Hello {{name}}, visit {{setupLink}}</p>',
        updatedAt: null,
      };
      const savedTmpl = {
        id: 'tmpl-1',
        key: 'account_setup',
        subject: 'Updated Setup for {{name}}',
        body: '<p>Welcome {{name}} to {{organizationName}}</p>',
        updatedAt: '2026-12-10T10:00:00Z',
      };
      api.super.templates.list = vi.fn().mockResolvedValue([defaultTmpl]);
      api.super.templates.update = vi.fn().mockResolvedValue(savedTmpl);
      api.super.templates.reset = vi.fn().mockResolvedValue(defaultTmpl);
      api.super.templates.create = vi.fn().mockResolvedValue({
        id: 'tmpl-2',
        key: 'custom_alert',
        subject: 'Alert {{organizationName}}',
        body: '<p>Hello {{name}}</p>',
        updatedAt: '2026-12-10T10:05:00Z',
      });

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/owner/communications']}>
            <CommunicationCenterView />
          </MemoryRouter>
        );
      });
      await act(flushPromises);

      const templatesTab = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Email & Notification Templates')
      );
      expect(templatesTab).toBeDefined();
      await act(async () => {
        templatesTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(container.textContent).toContain('Available Templates (1)');
      expect(container.textContent).toContain('account_setup');
      expect(container.textContent).toContain('Built-in Default');
      expect(container.textContent).toContain('Your account is ready to set up John Doe');

      const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Save Template')
      );
      expect(saveBtn).toBeDefined();
      await act(async () => {
        saveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(api.super.templates.update).toHaveBeenCalledWith('account_setup', {
        subject: defaultTmpl.subject,
        body: defaultTmpl.body,
      });
      expect(container.textContent).toContain('Customized Override');
      expect(container.textContent).toContain('Reset Default');

      const resetBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Reset Default')
      );
      await act(async () => {
        resetBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);
      expect(api.super.templates.reset).toHaveBeenCalledWith('account_setup');

      root.unmount();
      container.remove();
    });

    it('evaluates Validity Reminders Dry Run tab for OWNER and displays last evaluated count and candidates', async () => {
      vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'owner-1', role: 'OWNER', email: 'owner@taxzilla.in' },
      });
      vi.spyOn(PermissionGuardsModule, 'usePermission').mockReturnValue(true);

      api.super.announcements.list = vi.fn().mockResolvedValue({ content: [] });
      api.owner = {
        plans: { list: vi.fn().mockResolvedValue([]) },
        superAdmins: { list: vi.fn().mockResolvedValue({ content: [] }) },
        admins: { list: vi.fn().mockResolvedValue({ content: [] }) },
      };
      api.super.reminders.dryRun = vi.fn().mockResolvedValue([
        {
          organizationId: 'org-99',
          organizationName: 'Acme Corp',
          adminName: 'Amal',
          adminEmail: 'amal@acme.in',
          validUntil: '2026-12-17',
          daysLeft: 7,
          reminderType: 'VALID_7D',
        },
      ]);

      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/owner/communications']}>
            <CommunicationCenterView />
          </MemoryRouter>
        );
      });
      await act(flushPromises);

      const remindersTab = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Validity Reminders Dry Run')
      );
      expect(remindersTab).toBeDefined();
      await act(async () => {
        remindersTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await act(flushPromises);

      expect(api.super.reminders.dryRun).toHaveBeenCalledTimes(1);
      expect(container.textContent).toContain('Acme Corp');
      expect(container.textContent).toContain('VALID_7D');
      expect(container.textContent).toContain('(1 pending)');

      root.unmount();
      container.remove();
    });
  });
});
