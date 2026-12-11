import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerPlansView from '../components/views/owner/OwnerPlansView';
import api from '../services/api';

describe('Plan Customization, Highlight & Reordering Tests', () => {
  let queryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  });

  const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 30));

  const samplePlans = [
    {
      id: 'plan-101',
      code: 'basic_tier',
      name: 'Basic Business',
      description: 'Starter accounting solution',
      priceMonthly: 499,
      priceYearly: 4999,
      trialDays: 7,
      sortOrder: 1,
      isHighlighted: false,
      status: 'ACTIVE',
      version: 1,
      entitlements: { maxFirms: 1, maxUsers: 2 },
    },
    {
      id: 'plan-102',
      code: 'pro_tier',
      name: 'Professional Tier',
      description: 'Advanced GST and multi-firm',
      priceMonthly: 999,
      priceYearly: 9999,
      trialDays: 14,
      sortOrder: 2,
      isHighlighted: true,
      status: 'ACTIVE',
      version: 2,
      entitlements: { maxFirms: 3, maxUsers: 10 },
    },
  ];

  it('renders cards with Highlight badge and Validation Extend count without Arrange Order controls', async () => {
    vi.spyOn(api.owner.plans, 'list').mockResolvedValue(samplePlans);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerPlansView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await flushPromises();

    // Verify Highlight badge on plan-102
    expect(container.textContent).toContain('Featured');
    expect(container.textContent).toContain('basic_tier');
    expect(container.textContent).toContain('pro_tier');

    // Verify Validation Extend Count
    expect(container.textContent).toContain('Validation Extend:');
    expect(container.textContent).toContain('7 days');
    expect(container.textContent).toContain('14 days');

    // Verify Arrange Order is removed from the plan card
    expect(container.textContent).not.toContain('Arrange Order:');
    const moveButtons = container.querySelectorAll('button[title*="Move Down"], button[title*="Move Up"]');
    expect(moveButtons.length).toBe(0);
  });

  it('Edit Plan drawer renders Plan Code, Validation Extend, Arrange Order, and Highlight checkbox, and submits properly', async () => {
    vi.spyOn(api.owner.plans, 'list').mockResolvedValue(samplePlans);
    const updateSpy = vi.spyOn(api.owner.plans, 'update').mockResolvedValue({
      id: 'plan-101',
      code: 'basic_tier_edited',
      name: 'Basic Business Edited',
      description: 'Starter accounting solution edited',
      trialDays: 10,
      sortOrder: 3,
      isHighlighted: true,
      priceMonthly: 499,
      priceYearly: 4999,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerPlansView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await flushPromises();

    // Click "Edit Plan" for Basic Business (1st plan)
    const editButtons = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.textContent.includes('Edit Plan')
    );
    expect(editButtons.length).toBe(2);

    await act(async () => {
      editButtons[0].click();
    });
    await flushPromises();

    // Check Drawer fields
    expect(container.textContent).toContain('Edit Plan: Basic Business');
    expect(container.textContent).toContain('Plan Code *');
    expect(container.textContent).toContain('Validation Extend Count (Days)');
    expect(container.textContent).toContain('Arrange Order');
    expect(container.textContent).toContain('Highlight Plan (Most Popular / Featured)');

    // Submit form (without price change so no step-up required)
    const saveButton = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Save Changes')
    );
    expect(saveButton).toBeDefined();

    await act(async () => {
      saveButton.click();
    });
    await flushPromises();

    expect(updateSpy).toHaveBeenCalledWith(
      'plan-101',
      expect.objectContaining({
        code: 'basic_tier',
        name: 'Basic Business',
        trialDays: 7,
        sortOrder: 1,
        isHighlighted: false,
      }),
      null
    );
  });

  it('Create Plan drawer allows entering Plan Code, Validation Extend, Arrange Order, and Highlight checkbox', async () => {
    vi.spyOn(api.owner.plans, 'list').mockResolvedValue(samplePlans);
    const _createSpy = vi.spyOn(api.owner.plans, 'create').mockResolvedValue({
      id: 'plan-103',
      code: 'enterprise_vip',
      name: 'Enterprise VIP',
      description: 'All-inclusive enterprise tier',
      trialDays: 30,
      sortOrder: 4,
      isHighlighted: true,
      priceMonthly: 1999,
      priceYearly: 19999,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerPlansView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await flushPromises();

    // Click "Create Plan" header button
    const createBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Create Plan')
    );
    expect(createBtn).toBeDefined();

    await act(async () => {
      createBtn.click();
    });
    await flushPromises();

    expect(container.textContent).toContain('Create New Plan');
    expect(container.textContent).toContain('Validation Extend Count (Days)');
    expect(container.textContent).toContain('Arrange Order');
    expect(container.textContent).toContain('Highlight Plan (Most Popular / Featured)');
  });
});
