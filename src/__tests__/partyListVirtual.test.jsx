// @vitest-environment jsdom
/** Item 11: a firm with thousands of parties mounts only the parties in view; small lists render as before. */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PartyListSidebar from '../components/views/parties/PartyListSidebar';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const parties = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Party ${String(i).padStart(5, '0')}`, balance: '10.00' }));
let container;
let root;
beforeEach(() => {
  // jsdom has no layout: give the scroll box a height so the virtualiser can work out its window.
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(340);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const render = (list, onSelectParty = vi.fn()) => act(() => root.render(
  <PartyListSidebar partyFilters={{}} filteredParties={list} setSelectedPartyId={vi.fn()} onSelectParty={onSelectParty} setPartySearchQuery={vi.fn()} />,
));
const mounted = () => [...container.querySelectorAll('span.truncate')].filter((s) => s.textContent.startsWith('Party ')).length;

describe('party list', () => {
  it('mounts only a window of 3,000 parties, and a mounted row still selects its party', () => {
    const onSelectParty = vi.fn();
    render(parties(3000), onSelectParty);
    expect(container.querySelector('[data-testid="party-list-virtual"]')).not.toBeNull();
    expect(mounted()).toBeGreaterThan(0);
    expect(mounted()).toBeLessThan(60);
    act(() => [...container.querySelectorAll('span.truncate')].find((s) => s.textContent === 'Party 00000').closest('[data-index]').click());
    expect(onSelectParty).toHaveBeenCalledWith('p0');
  });

  it('renders a small list in full, without the virtual container', () => {
    render(parties(40));
    expect(container.querySelector('[data-testid="party-list-virtual"]')).toBeNull();
    expect(mounted()).toBe(40);
  });
});
