import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WIDGET_CATALOG } from '../features/dashboard/components/CustomizeMenu';
import { normalizeHiddenWidgets } from '../features/dashboard/hooks/useDashboardRange';

describe('Dashboard Customize menu', () => {
  it('only offers widgets the backend accepts, so a saved toggle never snaps back', () => {
    const java = readFileSync(resolve(__dirname, '../../../taxzilla-backend/src/main/java/com/taxzilla/billing/dashboard/DashboardService.java'), 'utf8');
    const block = java.slice(java.indexOf('KNOWN_WIDGET_IDS = Set.of('), java.indexOf(');', java.indexOf('KNOWN_WIDGET_IDS = Set.of(')));
    const accepted = new Set(Array.from(block.matchAll(/"([A-Za-z]+)"/g), (m) => m[1]));
    const offered = WIDGET_CATALOG.flatMap((g) => g.items.map((i) => i.id));
    expect(offered.filter((id) => !accepted.has(id))).toEqual([]);
  });

  it('turns the legacy "charts" entry into individual charts so each can be shown again', () => {
    expect(normalizeHiddenWidgets(['charts', 'lowStock']).sort())
      .toEqual(['categorySales', 'lowStock', 'paymentModes', 'salesPurchaseTrend', 'topCustomers', 'topItems']);
    expect(normalizeHiddenWidgets(undefined)).toEqual([]);
    expect(normalizeHiddenWidgets(['topItems'])).toEqual(['topItems']);
  });
});
