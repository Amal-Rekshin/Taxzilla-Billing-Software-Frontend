// @vitest-environment jsdom
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { quickPages } from '../documents/documentService';
import { CLASSIC_PRESET, PRESET_TEMPLATES } from '../templates/presets';
import { getSampleInvoice } from '../templates/sampleInvoice';
import { isThermalTemplate, sampleToRecord, templatePreviewConfig, templateToPrintSettings } from '../templates/templateConfig';
import { ALL_CUSTOMIZABLE_COLUMNS } from '../utils/documentDataService';
import {
  ALLOWED_FONTS,
  ALLOWED_LAYOUTS,
  ALLOWED_PAPER_SIZES,
  COLUMN_CATALOG,
  LOCKED_COLUMNS,
  MAX_VISIBLE_COLUMNS,
  MIN_VISIBLE_COLUMNS,
  SECTION_CATALOG,
} from '../templates/templateCatalog';
import UniversalInvoiceRenderer from '../templates/UniversalInvoiceRenderer';

describe('Phase 3 - Template Catalog & Limits Contract Test', () => {
  it('mirrors backend TemplateConfigValidator whitelists and limits exactly', () => {
    // Whitelisted fonts (5)
    expect(ALLOWED_FONTS).toEqual(['Inter', 'Roboto', 'Lato', 'Montserrat', 'Open Sans']);

    // Whitelisted paper sizes (4)
    expect(ALLOWED_PAPER_SIZES).toEqual(['A4', 'A5', 'THERMAL_80MM', 'THERMAL_58MM']);

    // Whitelisted layouts (8)
    expect(ALLOWED_LAYOUTS).toEqual([
      'classic',
      'minimal',
      'bold',
      'elegant',
      'grid',
      'stripe',
      'compact',
      'thermal',
    ]);

    // Locked columns
    expect(LOCKED_COLUMNS).toEqual(['item_name', 'total']);

    // Visible column range limits
    expect(MIN_VISIBLE_COLUMNS).toBe(3);
    expect(MAX_VISIBLE_COLUMNS).toBe(12);

    // Column Catalog (13 columns)
    expect(COLUMN_CATALOG.length).toBe(13);
    const colKeys = COLUMN_CATALOG.map((c) => c.key);
    expect(colKeys).toEqual([
      'item_index',
      'item_name',
      'hsn_sac',
      'qty',
      'unit',
      'unit_price',
      'discount',
      'taxable_value',
      'cgst',
      'sgst',
      'igst',
      'cess',
      'total',
    ]);

    // Section Catalog (11 sections)
    expect(SECTION_CATALOG.length).toBe(11);
    const secKeys = SECTION_CATALOG.map((s) => s.key);
    expect(secKeys).toContain('company_header');
    expect(secKeys).toContain('invoice_meta');
    expect(secKeys).toContain('bill_to');
    expect(secKeys).toContain('ship_to');
    expect(secKeys).toContain('items_table');
    expect(secKeys).toContain('tax_summary');
    expect(secKeys).toContain('bank_details');
    expect(secKeys).toContain('terms_conditions');
    expect(secKeys).toContain('signature');
    expect(secKeys).toContain('qr_code');
    expect(secKeys).toContain('acknowledgement_slip');
  });

  it('contains exactly 8 valid preset definitions', () => {
    expect(PRESET_TEMPLATES.length).toBe(8);
    const keys = PRESET_TEMPLATES.map((p) => p.presetKey);
    expect(keys).toContain('classic');
    expect(keys).toContain('minimal');
    expect(keys).toContain('bold');
    expect(keys).toContain('elegant');
    expect(keys).toContain('grid');
    expect(keys).toContain('stripe');
    expect(keys).toContain('compact');
    expect(keys).toContain('thermal');
  });
});

describe('Templates are print settings of the document engine', () => {
  const draw = (preset, sample) => quickPages(sampleToRecord(sample), 'sale', { config: templatePreviewConfig(preset, sample), printer: isThermalTemplate(preset) ? 'thermal' : 'regular' }).layout;

  PRESET_TEMPLATES.forEach((preset) => {
    it.each([1, 12, 40])(`${preset.name}: every one of %i items, the number, the company and the total are on the document`, (count) => {
      const sample = getSampleInvoice(count, false);
      const html = draw(preset, sample).pages.join('');
      expect(html).toContain('Taxzilla Accounts Solutions');
      expect(html).toContain(sample.docNo);
      sample.items.forEach((item) => expect(html).toContain(item.name));
      expect(html).toContain('₹');
      expect(html).toContain('SAMPLE');
    });
  });

  it('a template paper, colours, font and margins become print settings', () => {
    const s = templateToPrintSettings({ ...CLASSIC_PRESET, paperSize: 'A5', orientation: 'landscape', fontFamily: 'Roboto', topMargin: 14 });
    expect(s).toMatchObject({ paperSize: 'A5', orientation: 'Landscape', fontFamily: 'Roboto, sans-serif', topMargin: 14 });
    expect(s.theme.primary).toBe('#753C8D');
    const eco = templateToPrintSettings({ ...CLASSIC_PRESET, saveInk: true });
    expect([eco.theme.headerBg, eco.theme.tableHeaderBg, eco.theme.grandTotalBg]).toEqual(['#ffffff', '#ffffff', '#ffffff']);
  });

  it('only known columns are kept, in the order of the template', () => {
    const { columns } = templateToPrintSettings({ columns: [{ key: 'total', label: 'Sum', visible: true }, { key: 'item_name', label: 'Goods', visible: true }, { key: '<script>', visible: true }] });
    expect(columns.slice(0, 2).map((c) => c.label)).toEqual(['Sum', 'Goods']);
    expect(columns.every((c) => ALL_CUSTOMIZABLE_COLUMNS.some((x) => x.key === c.key))).toBe(true);
    expect(columns.filter((c) => c.visible)).toHaveLength(2);
  });

  it('thermal presets use the receipt layout', () => {
    const thermal = PRESET_TEMPLATES.find((p) => p.presetKey === 'thermal');
    expect(isThermalTemplate(thermal)).toBe(true);
    expect(draw(thermal, getSampleInvoice(5)).thermal).toBe(true);
    expect(isThermalTemplate(CLASSIC_PRESET)).toBe(false);
  });

  it('GST: a local sample shows CGST and SGST, an inter-state one IGST only', () => {
    const local = draw(CLASSIC_PRESET, getSampleInvoice(2, false)).pages.join('');
    expect(local).toContain('CGST');
    expect(local).not.toContain('IGST');
    const inter = draw(CLASSIC_PRESET, getSampleInvoice(1, true)).pages.join('');
    expect(inter).toContain('data-total="igst"');
    expect(inter).not.toContain('data-total="cgst"');
  });

  it('the renderer of the template pages draws with the engine', () => {
    const sample = getSampleInvoice(2, false);
    expect(renderToString(<UniversalInvoiceRenderer invoice={sample} config={CLASSIC_PRESET} />)).toContain('universal-invoice-renderer');
  });
});
