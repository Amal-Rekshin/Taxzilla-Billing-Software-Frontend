// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReportDocumentShareModal from '../components/common/ReportDocumentShareModal';
import DayBookReportView from '../components/views/reports/DayBookReportView';
import { createDocumentPdf } from '../documents/documentService';
import api from '../services/api';
import partiesStorage from '../utils/partiesStorage';
import {
  buildSummaryPdfBlob,
  fetchOrBuildDocumentPdfFile,
  shareDocumentWithPdf,
} from '../utils/reportDocumentShare';
import salesStorage from '../utils/salesStorage';
import { formatDateDisplay } from '../utils/dateUtils';

// The PDF itself is covered by documentEngine tests; here it only has to be the engine's file.
vi.mock('../documents/documentService', async (importOriginal) => ({
  ...(await importOriginal()),
  createDocumentPdf: vi.fn(async (record) => {
    const fileName = `${record.docNo || record.invoiceNo || record.refNo}.pdf`;
    const blob = new Blob(['%PDF-1.4 engine %%EOF'], { type: 'application/pdf' });
    return { blob, fileName, file: new File([blob], fileName, { type: 'application/pdf' }) };
  }),
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { await Promise.resolve(); });
  }
};

describe('Report PDF Sharing (WhatsApp, Email & Download)', () => {
  const today = formatDateDisplay(new Date());
  const DOC_UUID = '11111111-2222-4333-8444-555555555555';

  let anchorClicks;
  let createdUrls;
  let origCreateObjectURL;
  let origRevokeObjectURL;

  beforeEach(() => {
    vi.clearAllMocks();
    anchorClicks = [];
    createdUrls = [];
    origCreateObjectURL = URL.createObjectURL;
    origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((blob) => {
      createdUrls.push(blob);
      return 'blob:taxzilla-pdf-test';
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function recordClick() {
      anchorClicks.push({ download: this.download, href: this.href });
    });
  });

  afterEach(() => {
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('builds a valid %PDF-1.4 summary blob for local or unsupported rows', async () => {
    const blob = buildSummaryPdfBlob({
      id: 'job-1',
      refNo: 'JOB-001',
      type: 'Job Work Out',
      partyName: 'Sri Murugan Works',
      date: today,
      total: 4250,
    }, 'Rekshin Enterprises');

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/pdf');
    const text = await blob.text();
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('JOB-001');
    expect(text).toContain('Sri Murugan Works');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('every shared PDF is the document service PDF, of the type of the row', async () => {
    const serverPdf = vi.spyOn(api.documents, 'downloadPdf');
    const row = { id: DOC_UUID, refNo: 'INV-0001', type: 'Sale', partyName: 'Guna', total: 47 };
    const out = await fetchOrBuildDocumentPdfFile(row);
    expect(createDocumentPdf).toHaveBeenLastCalledWith(row, 'sale');
    expect(out).toMatchObject({ source: 'document', fileName: 'INV-0001.pdf' });
    await fetchOrBuildDocumentPdfFile({ refNo: 'EXP-1', type: 'Expense' });
    expect(createDocumentPdf.mock.lastCall[1]).toBe('expense');
    expect(serverPdf).not.toHaveBeenCalled();
  });

  it('a document that cannot be drawn is not shared and leaves no empty tab', async () => {
    createDocumentPdf.mockRejectedValueOnce(new Error('This document belongs to another firm.'));
    const tab = { location: { href: '' }, opener: 'parent', close: vi.fn() };
    await expect(shareDocumentWithPdf({ channel: 'whatsapp', row: { refNo: 'INV-9', type: 'Sale' }, open: () => tab })).rejects.toThrow(/another firm/);
    expect(tab.close).toHaveBeenCalled();
    expect(tab.location.href).toBe('');
  });

  it('downloads the PDF and opens prefilled WhatsApp & Email URLs cleanly', async () => {
    vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
      { id: 'p-1', name: 'Guna', phone: '9876543210', email: 'guna@example.com' },
    ]);
    vi.spyOn(api.documentShare, 'whatsapp').mockRejectedValue(new Error('offline'));

    const fakeWin = { location: { href: '' }, opener: 'parent' };
    const openFn = vi.fn(() => fakeWin);
    const waRes = await shareDocumentWithPdf({
      channel: 'whatsapp',
      row: { id: DOC_UUID, refNo: 'INV-0001', type: 'Sale', partyId: 'p-1', partyName: 'Guna', total: 47 },
      open: openFn,
    });
    expect(waRes.ok).toBe(true);
    expect(anchorClicks[0]?.download).toBe('INV-0001.pdf');
    expect(openFn).toHaveBeenCalledWith('', '_blank');
    expect(fakeWin.opener).toBeNull();
    expect(fakeWin.location.href).toContain('https://wa.me/919876543210?text=');
    expect(decodeURIComponent(fakeWin.location.href)).toContain('INV-0001');

    const navigated = [];
    const emailRes = await shareDocumentWithPdf({
      channel: 'email',
      row: { id: DOC_UUID, refNo: 'INV-0001', type: 'Sale', partyId: 'p-1', partyName: 'Guna', total: 47 },
      navigate: (u) => navigated.push(u),
    });
    expect(emailRes.ok).toBe(true);
    expect(anchorClicks[1]?.download).toBe('INV-0001.pdf');
    expect(navigated[0]).toContain('mailto:guna@example.com?');
    expect(decodeURIComponent(navigated[0])).toContain('INV-0001');
  });

  it('opens working PDF Share modal from DayBookReportView and triggers real share/download actions', async () => {
    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
      {
        id: 'sale-local-1',
        invoiceNo: 'INV-0001',
        date: today,
        partyName: 'Guna',
        paymentType: 'Credit',
        total: 47,
        phone: '9876543210',
        email: 'guna@example.com',
      },
    ]);
    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([]);

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => ({ location: { href: '' }, opener: null }));

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(<DayBookReportView />);
      });
      await flush();

      const shareBtn = container.querySelector('button[aria-label^="Share "]');
      expect(shareBtn).toBeTruthy();
      await act(async () => {
        shareBtn.click();
      });
      await flush();

      const modal = document.body.querySelector('[data-testid="report-document-share-modal"]');
      expect(modal).toBeTruthy();
      expect(modal.textContent).toContain('Share #INV-0001 (Sale)');
      expect(modal.textContent).toContain('Share via WhatsApp');
      expect(modal.textContent).toContain('Share via Email');
      expect(modal.textContent).toContain('Download PDF');

      const buttons = Array.from(modal.querySelectorAll('button'));
      const downloadBtn = buttons.find((b) => b.textContent?.includes('Download PDF'));
      const waBtn = buttons.find((b) => b.textContent?.includes('Share via WhatsApp'));

      await act(async () => {
        downloadBtn.click();
      });
      await flush();
      expect(anchorClicks.some((c) => c.download === 'INV-0001.pdf')).toBe(true);

      await act(async () => {
        waBtn.click();
      });
      await flush();
      expect(openSpy).toHaveBeenCalled();

      await act(async () => {
        root.unmount();
      });
    } finally {
      container.remove();
    }
  });
});
