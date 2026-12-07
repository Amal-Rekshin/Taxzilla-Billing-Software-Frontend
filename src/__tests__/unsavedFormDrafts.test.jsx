import React, { act, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStore } from '../services/api';
import salesStorage from '../utils/salesStorage';
import AddExpenseFullPage from '../components/views/reports/AddExpenseFullPage';
import TaxzillaPosView from '../components/views/sales/TaxzillaPosView';
import UnsavedWorkGuard from '../components/common/UnsavedWorkGuard';
import withDraftScope, { useUnsavedTabs } from '../components/common/withDraftScope';
import { confirmLosingWork, syncDraftScope, tabSignature, unsavedForms } from '../utils/unsavedForms';

const FIRM_A = '11111111-1111-1111-1111-111111111111';
const FIRM_B = '22222222-2222-2222-2222-222222222222';
let user;
let firm;

// A small form with the same parts as the real ones: tabs, a stored draft, save and close.
const blank = (id = 1) => ({ id, name: `Estimate #${id}`, partyName: '', rows: [{ id: 1, item: '', amount: '' }] });
function DemoForm({ onClose, onSave, editData = null }) {
  const [tabs, setTabs] = useState(() => {
    if (editData) return [{ ...blank(), ...editData }];
    const saved = salesStorage.getEstimateDraftTabs();
    return saved.length ? saved : [blank()];
  });
  useUnsavedTabs(tabs);
  useEffect(() => {
    if (!editData) salesStorage.saveEstimateDraftTabs(tabs);
  }, [tabs, editData]);
  return (
    <div>
      <span data-testid="party">{tabs[0].partyName}</span>
      <button type="button" data-testid="type" onClick={() => setTabs([{ ...tabs[0], partyName: 'Customer A' }])}>type</button>
      <button type="button" data-testid="tick" onClick={() => setTabs([{ ...tabs[0], invoiceTime: '10:01 AM', refNo: 'EST-9' }])}>tick</button>
      <button type="button" data-testid="save" onClick={() => onSave?.({})}>save</button>
      <button type="button" data-testid="close" onClick={onClose}>close</button>
    </div>
  );
}
const Demo = withDraftScope(DemoForm, { key: 'demo', clearDraft: () => salesStorage.clearEstimateDraftTabs() });

function Nav() {
  const navigate = useNavigate();
  return (
    <>
      <span data-testid="path">{useLocation().pathname}</span>
      <button type="button" data-testid="go" onClick={() => navigate('/other')}>go</button>
      <button type="button" data-testid="login" onClick={() => navigate('/login')}>login</button>
    </>
  );
}
function DemoRoute({ editData }) {
  const navigate = useNavigate();
  return <Demo editData={editData} onSave={() => navigate('/list')} onClose={() => navigate('/list')} />;
}

describe('unsaved work in document forms', () => {
  let container;
  let root;
  const get = (id) => container.querySelector(`[data-testid="${id}"]`);
  const click = (el) => act(async () => el.click());
  const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  const path = () => get('path').textContent;
  const switchTo = (next) => act(async () => {
    firm = next;
    window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed'));
  });
  const render = (el) => act(async () => root.render(el));
  const renderDemo = (editData) => render(
    <MemoryRouter initialEntries={['/form']}>
      <Nav />
      <UnsavedWorkGuard />
      <Routes>
        <Route path="/form" element={<DemoRoute editData={editData} />} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </MemoryRouter>
  );
  const refreshIsBlocked = () => {
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  };

  beforeEach(() => {
    user = { id: 'user-1' };
    firm = FIRM_A;
    vi.spyOn(authStore, 'getUser').mockImplementation(() => user);
    vi.spyOn(authStore, 'getBusinessId').mockImplementation(() => firm);
    // Start every test as a fresh sign-in, so nothing is left from the one before.
    user = null;
    syncDraftScope();
    user = { id: 'user-1' };
    syncDraftScope();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  describe('1. drafts stay with one firm and one user', () => {
    const fill = () => {
      salesStorage.savePosDraftTabs([{ id: 1, name: '#1', billItems: [{ itemName: 'Firm A item' }] }]);
      salesStorage.saveExpenseDraftTabs([{ id: 1, title: 'Expense #1', partyNameOrPhone: 'Firm A vendor' }]);
      salesStorage.saveSaleInvoiceDraftTabs([{ id: 1, title: 'Sale #1', billingName: 'Firm A customer' }]);
    };
    const left = () => [salesStorage.getPosDraftTabs(), salesStorage.getExpenseDraftTabs(), salesStorage.getSaleInvoiceDraftTabs()].map((l) => l.length);

    it('clears every draft when the firm changes', async () => {
      fill();
      await switchTo(FIRM_B);
      expect(left()).toEqual([0, 0, 0]);
    });

    it('clears every draft on sign-out and when another user signs in', async () => {
      fill();
      user = null;
      window.dispatchEvent(new CustomEvent('taxzilla_auth_changed', { detail: { loggedOut: true } }));
      expect(left()).toEqual([0, 0, 0]);
      user = { id: 'user-1' };
      syncDraftScope();
      fill();
      user = { id: 'user-2' };
      syncDraftScope();
      expect(left()).toEqual([0, 0, 0]);
    });

    it('keeps drafts when the event fires for the same firm, or the firm is only being loaded', async () => {
      fill();
      await switchTo(FIRM_A);
      await switchTo(null);
      await switchTo(FIRM_A);
      expect(left()).toEqual([1, 1, 1]);
    });

    it('restarts an open new form empty, and closes an open edit', async () => {
      await renderDemo();
      await click(get('type'));
      expect(get('party').textContent).toBe('Customer A');
      await switchTo(FIRM_B);
      expect(get('party').textContent).toBe('');
      expect(salesStorage.getEstimateDraftTabs()[0].partyName).toBe('');

      await renderDemo({ partyName: 'Firm B customer' });
      await switchTo(FIRM_A);
      expect(path()).toBe('/list');
    });

    it('restarts the real POS page empty', async () => {
      salesStorage.savePosDraftTabs([{ id: 1, name: '#1', billItems: [], remarks: 'firm A', customerSearch: 'Firm A walk-in' }]);
      await render(<MemoryRouter><TaxzillaPosView /></MemoryRouter>);
      expect(salesStorage.getPosDraftTabs().some((t) => t.customerSearch === 'Firm A walk-in')).toBe(true);
      await switchTo(FIRM_B);
      expect(salesStorage.getPosDraftTabs().some((t) => t.customerSearch === 'Firm A walk-in')).toBe(false);
    });
  });

  describe('2. work is not lost without a question', () => {
    it('holds a page change until the user answers', async () => {
      await renderDemo();
      await click(get('type'));
      await click(get('go'));
      expect(path()).toBe('/form');
      await click(button('Keep editing'));
      expect(path()).toBe('/form');
      expect(get('party').textContent).toBe('Customer A');
      await click(get('go'));
      await click(button('Discard changes'));
      expect(path()).toBe('/other');
      expect(unsavedForms()).toHaveLength(0);
    });

    it('asks before closing the form and before a refresh', async () => {
      await renderDemo();
      await click(get('type'));
      expect(refreshIsBlocked()).toBe(true);
      await click(get('close'));
      expect(path()).toBe('/form');
      await click(button('Discard changes'));
      expect(path()).toBe('/list');
      expect(refreshIsBlocked()).toBe(false);
    });

    it('does not ask for an untouched form, for the clock and number, or after saving', async () => {
      await renderDemo();
      await click(get('tick'));
      expect(refreshIsBlocked()).toBe(false);
      await click(get('go'));
      expect(path()).toBe('/other');
    });

    it('saves and leaves without a question', async () => {
      await renderDemo();
      await click(get('type'));
      await click(get('save'));
      expect(path()).toBe('/list');
      expect(refreshIsBlocked()).toBe(false);
    });

    it('also asks for an edit, and never holds back sign-in', async () => {
      await renderDemo({ partyName: 'Old name' });
      await click(get('type'));
      await click(get('go'));
      expect(path()).toBe('/form');
      await click(button('Keep editing'));
      await click(get('login'));
      expect(path()).toBe('/login');
    });

    it('asks before a firm switch or sign-out, and keeps the work on Cancel', async () => {
      await renderDemo();
      expect(await confirmLosingWork('firm')).toBe(true);
      await click(get('type'));
      const answer = confirmLosingWork('firm');
      await act(async () => {});
      await click(button('Keep editing'));
      expect(await answer).toBe(false);
      expect(get('party').textContent).toBe('Customer A');
    });

    it('treats an empty tab as empty whatever its number, time and blank rows', () => {
      expect(tabSignature(blank(1))).toBe(tabSignature({ ...blank(2), invoiceTime: '1:00 PM', rows: [{ id: 5 }, { id: 6, qty: '' }] }));
      expect(tabSignature(blank(1))).not.toBe(tabSignature({ ...blank(1), rows: [{ id: 1, item: 'Pen', amount: 5 }] }));
    });
  });

  describe('3. editing an expense does not fill the draft', () => {
    it('keeps the edited expense out of the drafts, and keeps an existing new draft', async () => {
      salesStorage.saveExpenseDraftTabs([{ id: 1, title: 'Expense #1', partyNameOrPhone: 'New vendor', rows: [] }]);
      await render(
        <MemoryRouter>
          <AddExpenseFullPage editData={{ id: 'x1', expenseNo: 'EXP-0007', partyNameOrPhone: 'Old vendor', items: [] }} onClose={() => {}} />
        </MemoryRouter>
      );
      const drafts = salesStorage.getExpenseDraftTabs();
      expect(drafts).toHaveLength(1);
      expect(drafts[0].partyNameOrPhone).toBe('New vendor');
      expect(drafts.some((t) => t.originalRecordId)).toBe(false);
    });
  });
});
