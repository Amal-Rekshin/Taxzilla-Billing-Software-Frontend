// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CommonTableRowActions from '../components/common/CommonTableRowActions';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let host;

function mount(props) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root.render(<CommonTableRowActions row={{ id: 'x', docNo: 'INV-1', total: 100, balance: 100, status: 'Unpaid' }} {...props} />);
  });
}

const openMenu = () => {
  const btn = host.querySelector('button[title="More actions"], button[title="More"]') || [...host.querySelectorAll('button')].pop();
  act(() => { btn.click(); });
};
const menuButtons = () => [...document.body.querySelectorAll('div.w-52 button')];

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  document.body.innerHTML = '';
});

describe('CommonTableRowActions ⋮ menu', () => {
  it('disables items listed in disabledActions, with the reason as tooltip, and does not fire them', () => {
    const onReceivePayment = vi.fn();
    const onViewEdit = vi.fn();
    mount({ disabledActions: { 'Receive Payment': 'Invoice is fully paid' }, onReceivePayment, onViewEdit });
    openMenu();
    const pay = menuButtons().find((b) => b.textContent.includes('Receive Payment'));
    expect(pay.disabled).toBe(true);
    expect(pay.title).toBe('Invoice is fully paid');
    act(() => pay.click());
    expect(onReceivePayment).not.toHaveBeenCalled();

    const edit = menuButtons().find((b) => b.textContent.includes('View/Edit'));
    expect(edit.disabled).toBe(false);
    act(() => edit.click());
    expect(onViewEdit).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', () => {
    mount({});
    openMenu();
    expect(menuButtons().length).toBeGreaterThan(0);
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(menuButtons().length).toBe(0);
  });

  it('closes after choosing an action', () => {
    mount({ onViewHistory: vi.fn() });
    openMenu();
    act(() => menuButtons().find((b) => b.textContent.includes('View History')).click());
    expect(menuButtons().length).toBe(0);
  });
});
