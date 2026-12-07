// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnboardingChecklist } from '../features/dashboard/components/OnboardingChecklist';
import itemsStorage from '../utils/itemsStorage';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;
let mockWidgetData = {};

vi.mock('../features/dashboard/hooks/useDashboardQuery', () => ({
  useDashboardQuery: ({ widget }) => {
    const val = mockWidgetData[widget];
    if (val !== undefined) {
      return {
        data: val.data,
        isLoading: val.isLoading || false,
        isError: val.isError || false,
        error: val.error || null,
        refetch: vi.fn(),
      };
    }
    return { data: null, isLoading: false, isError: false, refetch: vi.fn() };
  },
}));

const mockSteps = [
  { id: 'business_details', title: 'Business Details', description: 'Address & tax numbers', completed: true, link: '/settings' },
  { id: 'business_logo', title: 'Business Logo', description: 'Upload company logo', completed: true, link: '/settings' },
  { id: 'first_item', title: 'First Item', description: 'Add inventory item', completed: true, link: '/items' },
  { id: 'first_party', title: 'First Customer', description: 'Add customer details', completed: true, link: '/parties' },
  { id: 'first_invoice', title: 'First Invoice', description: 'Create and send invoice', completed: true, link: '/create-sale' },
  { id: 'invoice_template', title: 'Invoice Template', description: 'Choose a template design', completed: false, link: '/settings' },
];

async function renderChecklist(props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<OnboardingChecklist {...props} />);
  });
}

describe('OnboardingChecklist Instant Auto-Update', () => {
  beforeEach(() => {
    mockWidgetData['onboarding'] = {
      data: {
        dismissed: false,
        completedCount: 5,
        totalCount: 6,
        allCompleted: false,
        steps: [...mockSteps],
      },
    };

    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    if (root) act(() => root.unmount());
    root = null;
    container?.remove();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('instantly marks Invoice Template as completed when requirement is satisfied without page reload', async () => {
    await renderChecklist();

    // Initially 5 of 6 completed, Invoice Template is unchecked
    expect(container.textContent).toContain('5 of 6 completed');
    const templateStep = container.querySelector('[data-testid="onboarding-step-invoice_template"]');
    expect(templateStep).not.toBeNull();
    expect(templateStep.querySelector('svg.text-emerald-600')).toBeNull(); // Not checked

    // User selects a template or saves print settings (the flag is per firm):
    await act(async () => {
      sessionStorage.setItem('taxzilla_active_business_id', 'firm-1');
      localStorage.setItem('taxzilla_template_configured_firm-1', 'true');
      window.dispatchEvent(new CustomEvent('taxzilla_template_updated', { detail: { templateId: 'tally' } }));
    });

    // Check that it updated INSTANTLY without page reload:
    expect(container.textContent).toContain('6 of 6 completed');
    expect(templateStep.querySelector('svg.text-emerald-600')).not.toBeNull(); // Now checked!
    expect(templateStep.textContent).toContain('Invoice Template');
  });

  it('instantly updates when first item is added and event is dispatched', async () => {
    // Initial state with first_item uncompleted
    const stepsWithUncompletedItem = mockSteps.map((s) =>
      s.id === 'first_item' ? { ...s, completed: false } : s
    );
    mockWidgetData['onboarding'] = {
      data: {
        dismissed: false,
        completedCount: 4,
        totalCount: 6,
        allCompleted: false,
        steps: stepsWithUncompletedItem,
      },
    };

    await renderChecklist();
    expect(container.textContent).toContain('4 of 6 completed');

    // Simulate item created in memory and event dispatched
    vi.spyOn(itemsStorage, 'getItems').mockReturnValue([{ id: 'item-1', name: 'Service A' }]);

    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_items_data_updated'));
    });

    // Auto-updates immediately to include the completed item!
    expect(container.textContent).toContain('5 of 6 completed');
    const itemStep = container.querySelector('[data-testid="onboarding-step-first_item"]');
    expect(itemStep.querySelector('svg.text-emerald-600')).not.toBeNull();
  });

  it('instantly updates when first party customer is added without reload', async () => {
    const stepsWithUncompletedParty = mockSteps.map((s) =>
      s.id === 'first_party' ? { ...s, completed: false } : s
    );
    mockWidgetData['onboarding'] = {
      data: {
        dismissed: false,
        completedCount: 4,
        totalCount: 6,
        allCompleted: false,
        steps: stepsWithUncompletedParty,
      },
    };

    await renderChecklist();
    expect(container.textContent).toContain('4 of 6 completed');

    vi.spyOn(partiesStorage, 'getParties').mockReturnValue([{ id: 'p-1', name: 'Customer XYZ' }]);

    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_parties_data_updated'));
    });

    expect(container.textContent).toContain('5 of 6 completed');
    const partyStep = container.querySelector('[data-testid="onboarding-step-first_party"]');
    expect(partyStep.querySelector('svg.text-emerald-600')).not.toBeNull();
  });

  it('instantly updates when first invoice is created without reload', async () => {
    const stepsWithUncompletedInvoice = mockSteps.map((s) =>
      s.id === 'first_invoice' ? { ...s, completed: false } : s
    );
    mockWidgetData['onboarding'] = {
      data: {
        dismissed: false,
        completedCount: 4,
        totalCount: 6,
        allCompleted: false,
        steps: stepsWithUncompletedInvoice,
      },
    };

    await renderChecklist();
    expect(container.textContent).toContain('4 of 6 completed');

    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([{ id: 'inv-1', total: 1000 }]);

    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_sales_data_updated'));
    });

    expect(container.textContent).toContain('5 of 6 completed');
    const invoiceStep = container.querySelector('[data-testid="onboarding-step-first_invoice"]');
    expect(invoiceStep.querySelector('svg.text-emerald-600')).not.toBeNull();
  });
});
