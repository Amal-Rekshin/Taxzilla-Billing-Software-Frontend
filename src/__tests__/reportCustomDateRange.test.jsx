// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../hooks/useAssignedFirms', () => ({
  useAssignedFirms: () => ({ firmFilterOptions: ['All Firms'], firmFilterOptionsUpper: ['ALL FIRMS'] }),
}));

import { ReportTopBarFilters } from '../components/common/CommonReportFilters';
import { getLiveDatePresets } from '../utils/dateUtils';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** The period handler every legacy report view uses: apply the preset's dates when the preset exists. */
function ReportHarness({ onState }) {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(getLiveDatePresets()['This Month'].startDisplay);
  const [toDate, setToDate] = useState(getLiveDatePresets()['This Month'].endDisplay);
  onState({ period, fromDate, toDate });
  const handlePeriodChange = (val) => {
    setPeriod(val);
    const p = getLiveDatePresets()[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };
  return (
    <ReportTopBarFilters
      period={period}
      onPeriodChange={handlePeriodChange}
      fromDate={fromDate}
      onFromDateChange={setFromDate}
      toDate={toDate}
      onToDateChange={setToDate}
    />
  );
}

let container;
let root;
let state;

const click = (el) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const button = (text) => [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const byText = (text) => [...container.querySelectorAll('div,span')].find((el) => el.children.length === 0 && el.textContent.trim() === text);
const typeInto = (input, value) => act(() => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});

async function openCustom() {
  await click(container.querySelector('button')); // period pill
  await click([...container.querySelectorAll('div')].find((d) => d.textContent === 'Custom' && d.onclick !== undefined && d.querySelector('span')?.textContent === 'Custom'));
}

describe('ReportTopBarFilters custom date range', () => {
  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(() => root.render(<ReportHarness onState={(s) => { state = s; }} />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('has no Custom preset, so period handlers keep the picked dates', () => {
    expect(getLiveDatePresets().Custom).toBeUndefined();
  });

  it('choosing Custom keeps the current range and opens the calendar', async () => {
    const before = { ...state };
    await openCustom();
    expect(state.period).toBe('Custom');
    expect(state.fromDate).toBe(before.fromDate);
    expect(state.toDate).toBe(before.toDate);
    expect(button('Apply Filter')).toBeTruthy();
  });

  it('applies a typed range to the page instead of clearing it', async () => {
    await openCustom();
    const [from, to] = container.querySelectorAll('input[placeholder="DD-MM-YYYY"]');
    await typeInto(from, '05-10-2026');
    await typeInto(to, '20-10-2026');
    await click(button('Apply Filter'));
    expect(state).toEqual({ period: 'Custom', fromDate: '05/10/2026', toDate: '20/10/2026' });
    expect(container.textContent).toContain('05/10/2026 To 20/10/2026');
  });

  it('applies a range picked on the calendar, and a single day as that day', async () => {
    await openCustom();
    await click(byText('3'));
    await click(byText('9'));
    await click(button('Apply Filter'));
    expect(state.period).toBe('Custom');
    expect(state.fromDate).toMatch(/^03\/\d{2}\/\d{4}$/);
    expect(state.toDate).toMatch(/^09\/\d{2}\/\d{4}$/);

    await click(container.querySelectorAll('button')[1]); // date pill reopens the calendar
    await click(byText('12'));
    await click(button('Apply Filter'));
    expect(state.fromDate).toMatch(/^12\//);
    expect(state.toDate).toBe(state.fromDate);
  });

  it('swaps a reversed range and rejects an invalid date', async () => {
    await openCustom();
    const [from, to] = container.querySelectorAll('input[placeholder="DD-MM-YYYY"]');
    await typeInto(from, '20-10-2026');
    await typeInto(to, '05-10-2026');
    await click(button('Apply Filter'));
    expect(state.fromDate).toBe('05/10/2026');
    expect(state.toDate).toBe('20/10/2026');

    await click(container.querySelectorAll('button')[1]);
    const [from2] = container.querySelectorAll('input[placeholder="DD-MM-YYYY"]');
    await typeInto(from2, 'not a date');
    await click(button('Apply Filter'));
    expect(container.querySelector('[role="alert"]')?.textContent).toMatch(/DD-MM-YYYY/);
    expect(state.fromDate).toBe('05/10/2026');
  });
});
