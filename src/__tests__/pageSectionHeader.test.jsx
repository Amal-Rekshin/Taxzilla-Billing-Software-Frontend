import { FileText, History, ShieldAlert } from 'lucide-react';
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PageSectionHeader from '../components/common/PageSectionHeader';

const TABS = [
  { id: 'audit', label: 'Audit Trail', icon: FileText },
  { id: 'logins', label: 'Login History', icon: History },
  { id: 'events', label: 'Security Events', icon: ShieldAlert },
];

function Stateful(props) {
  const [tab, setTab] = useState('audit');
  return <PageSectionHeader icon={FileText} title="Audit Trail & Security Monitoring" tabs={TABS} activeTab={tab} onTabChange={setTab} {...props} />;
}

describe('PageSectionHeader', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const render = (ui) => act(() => root.render(ui));

  it('renders the reference structure: icon box, h1 title, description, actions and badge', () => {
    render(
      <PageSectionHeader
        icon={FileText}
        title="Sale Invoices"
        description="Create sale invoices and record payments."
        badge={<span data-testid="badge">Live</span>}
        actions={<button type="button">Add Sale</button>}
      />,
    );
    const header = container.querySelector('header[data-testid="page-section-header"]');
    expect(header).toBeTruthy();
    expect(header.className).toContain('md:rounded-[14px]');
    expect(container.querySelector('p').className).toContain('line-clamp-2');
    expect(header.className).toContain('bg-white');
    const h1 = container.querySelector('h1');
    expect(h1.textContent).toBe('Sale Invoices');
    expect(container.textContent).toContain('Create sale invoices and record payments.');
    expect(container.querySelector('[data-testid="badge"]')).toBeTruthy();
    expect(container.querySelector('button').textContent).toBe('Add Sale');
    expect(container.querySelector('[aria-hidden="true"] svg')).toBeTruthy();
    expect(container.querySelector('[role="tablist"]')).toBeNull();
  });

  it('exposes state tabs as an ARIA tablist and marks the active tab beyond colour', () => {
    render(<Stateful />);
    const tablist = container.querySelector('[role="tablist"]');
    expect(tablist.getAttribute('aria-label')).toBe('Audit Trail & Security Monitoring sections');
    const tabs = [...container.querySelectorAll('[role="tab"]')];
    expect(tabs.map((t) => t.textContent)).toEqual(['Audit Trail', 'Login History', 'Security Events']);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].tabIndex).toBe(0);
    expect(tabs[1].tabIndex).toBe(-1);
    // Active state is also shape (raised surface, ring) and weight, not only colour.
    expect(tabs[0].className).toContain('bg-white');
    expect(tabs[0].className).toContain('font-bold');
    expect(tabs[0].className).toContain('h-9'); // 36px touch target on phones, 34px from md
  });

  it('changes tabs on click and with Arrow/Home/End keys (roving focus)', () => {
    render(<Stateful />);
    const tab = (i) => container.querySelectorAll('[role="tab"]')[i];
    act(() => tab(1).click());
    expect(tab(1).getAttribute('aria-selected')).toBe('true');

    const tablist = container.querySelector('[role="tablist"]');
    act(() => tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(tab(2).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab(2));
    act(() => tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(tab(0).getAttribute('aria-selected')).toBe('true'); // wraps
    act(() => tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })));
    expect(tab(2).getAttribute('aria-selected')).toBe('true');
    act(() => tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })));
    expect(tab(0).getAttribute('aria-selected')).toBe('true');
  });

  it('renders route tabs as navigation links with aria-current on the active route', () => {
    render(
      <MemoryRouter>
        <PageSectionHeader
          icon={FileText}
          title="Items"
          tabs={[
            { id: 'PRODUCTS', label: 'Products', to: '/items' },
            { id: 'CATEGORY', label: 'Categories', to: '/item-categories' },
          ]}
          activeTab="CATEGORY"
        />
      </MemoryRouter>,
    );
    const nav = container.querySelector('nav[aria-label="Items sections"]');
    expect(nav).toBeTruthy();
    const links = [...nav.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/items', '/item-categories']);
    expect(links[1].getAttribute('aria-current')).toBe('page');
    expect(links[0].getAttribute('aria-current')).toBeNull();
  });

  it('renders an accessible back button and breadcrumbs when given', () => {
    const onBack = vi.fn();
    render(
      <PageSectionHeader
        icon={FileText}
        title="Loyalty Points Setup"
        onBack={onBack}
        backLabel="Back to Loyalty Points"
        breadcrumbs={[{ label: 'Settings' }, { label: 'Party' }]}
      />,
    );
    const back = container.querySelector('button[aria-label="Back to Loyalty Points"]');
    expect(back.className).toContain('w-9');
    act(() => back.click());
    expect(onBack).toHaveBeenCalledTimes(1);
    const crumbs = container.querySelector('nav[aria-label="Breadcrumb"]');
    expect(crumbs.textContent).toContain('Settings');
    expect(crumbs.querySelector('[aria-current="page"]').textContent).toBe('Party');
  });

  it('keeps the same layout on the dark Developer console tone', () => {
    render(<PageSectionHeader icon={FileText} title="Feature Flags" description="Rollouts" tone="dark" tabs={TABS} activeTab="audit" />);
    const header = container.querySelector('header');
    expect(header.className).toContain('bg-slate-900');
    expect(container.querySelector('h1').className).toContain('text-white');
    expect(container.querySelector('[role="tab"][aria-selected="true"]').className).toContain('text-white');
  });

  it('does not give the title block a flex basis when there are no tabs or actions (it would set height in a column)', () => {
    render(<PageSectionHeader icon={FileText} title="General Settings" description="Security and currency." breadcrumbs={[{ label: 'Settings' }]} />);
    const titleBlock = container.querySelector('h1').closest('.min-w-0.flex-1').parentElement;
    expect(titleBlock.className).not.toContain('flex-[1_1_22rem]');
    expect(titleBlock.parentElement.className).not.toContain('md:flex-row');
  });

  it('supports nested use as a subsection heading', () => {
    render(<PageSectionHeader icon={FileText} title="Platform Analytics" headingLevel={2} />);
    expect(container.querySelector('h1')).toBeNull();
    expect(container.querySelector('h2').textContent).toBe('Platform Analytics');
  });
});
