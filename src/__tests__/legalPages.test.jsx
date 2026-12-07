// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LegalFooter from '../components/views/legal/LegalFooter';
import LegalHeader from '../components/views/legal/LegalHeader';
import PrivacyPolicyView from '../components/views/legal/PrivacyPolicyView';
import TermsOfServiceView from '../components/views/legal/TermsOfServiceView';

describe('Legal Information Pages Suite', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    window.scrollTo = vi.fn();
    class MockIntersectionObserver {
      constructor(callback) {
        this.callback = callback;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    window.IntersectionObserver = MockIntersectionObserver;
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    vi.restoreAllMocks();
  });

  const renderComponent = async (element) => {
    await act(async () => {
      root.render(element);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  };

  describe('1. Terms of Service Page (/terms-of-service)', () => {
    it('renders hero title, last updated date, and Draft status badge', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/terms-of-service']}>
          <TermsOfServiceView />
        </MemoryRouter>
      );

      const h1 = container.querySelector('h1');
      expect(h1).not.toBeNull();
      expect(h1.textContent).toContain('Terms of Service');
      expect(container.textContent).toContain('Last Updated: November 18, 2026');
      expect(container.textContent).toContain('Draft – For Review');
      expect(document.title).toContain('Terms of Service');
    });

    it('contains all 15 required sections with corresponding anchor IDs', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/terms-of-service']}>
          <TermsOfServiceView />
        </MemoryRouter>
      );

      const requiredSections = [
        'introduction',
        'about-taxzilla',
        'account-registration',
        'user-roles-permissions',
        'subscription-plans-billing',
        'payments-refunds-cancellations',
        'acceptable-use-policy',
        'invoice-business-data',
        'data-storage-security',
        'third-party-integrations',
        'service-availability-modifications',
        'account-suspension-termination',
        'limitation-of-liability',
        'changes-to-terms',
        'contact-information',
      ];

      requiredSections.forEach((sectionId) => {
        const el = container.querySelector(`#${sectionId}`);
        expect(el, `Expected section #${sectionId} to be rendered`).not.toBeNull();
      });
    });

    it('renders sticky Table of Contents linking to all 15 sections', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/terms-of-service']}>
          <TermsOfServiceView />
        </MemoryRouter>
      );

      const tocNav = container.querySelector('nav[aria-label="Table of contents"]');
      expect(tocNav).not.toBeNull();

      const links = tocNav.querySelectorAll('a[href^="#"]');
      expect(links.length).toBe(15);
      expect(links[0].getAttribute('href')).toBe('#introduction');
      expect(links[14].getAttribute('href')).toBe('#contact-information');
    });

    it('renders official support contact email info@taxzilla.in', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/terms-of-service']}>
          <TermsOfServiceView />
        </MemoryRouter>
      );

      const emailLinks = container.querySelectorAll('a[href="mailto:info@taxzilla.in"]');
      expect(emailLinks.length).toBeGreaterThan(0);
    });
  });

  describe('2. Privacy Policy Page (/privacy-policy)', () => {
    it('renders hero title, last updated date, and DPDP Act compliance indicators', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/privacy-policy']}>
          <PrivacyPolicyView />
        </MemoryRouter>
      );

      const h1 = container.querySelector('h1');
      expect(h1).not.toBeNull();
      expect(h1.textContent).toContain('Privacy Policy');
      expect(container.textContent).toContain('Last Updated: November 18, 2026');
      expect(container.textContent).toContain('DPDP Act 2023 & Information Technology Act');
      expect(document.title).toContain('Privacy Policy');
    });

    it('contains all 17 required sections with corresponding anchor IDs', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/privacy-policy']}>
          <PrivacyPolicyView />
        </MemoryRouter>
      );

      const requiredSections = [
        'introduction',
        'information-we-collect',
        'personal-information',
        'business-firm-information',
        'invoice-transaction-data',
        'account-authentication-information',
        'how-we-use-information',
        'data-storage-security',
        'data-sharing-third-parties',
        'whatsapp-integration-data',
        'payment-gateway-information',
        'cookies-tracking-technologies',
        'data-retention',
        'user-rights-data-deletion',
        'childrens-privacy',
        'changes-to-privacy-policy',
        'contact-information',
      ];

      requiredSections.forEach((sectionId) => {
        const el = container.querySelector(`#${sectionId}`);
        expect(el, `Expected section #${sectionId} to be rendered`).not.toBeNull();
      });
    });

    it('renders Table of Contents with all 17 topics', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/privacy-policy']}>
          <PrivacyPolicyView />
        </MemoryRouter>
      );

      const tocNav = container.querySelector('nav[aria-label="Table of contents"]');
      expect(tocNav).not.toBeNull();

      const links = tocNav.querySelectorAll('a[href^="#"]');
      expect(links.length).toBe(17);
      expect(links[0].getAttribute('href')).toBe('#introduction');
      expect(links[9].getAttribute('href')).toBe('#whatsapp-integration-data');
      expect(links[16].getAttribute('href')).toBe('#contact-information');
    });

    it('specifically details WhatsApp Cloud API integration and payment gateway security', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/privacy-policy']}>
          <PrivacyPolicyView />
        </MemoryRouter>
      );

      const whatsappSection = container.querySelector('#whatsapp-integration-data');
      expect(whatsappSection.textContent).toContain('WhatsApp Business Cloud API');

      const paymentSection = container.querySelector('#payment-gateway-information');
      expect(paymentSection.textContent).toContain('PCI-DSS Level 1');
    });
  });

  describe('3. LegalHeader & LegalFooter Shared Layout', () => {
    it('LegalHeader provides cross-navigation between Terms and Privacy', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/terms-of-service']}>
          <LegalHeader activeDoc="terms" />
        </MemoryRouter>
      );

      const termsLinks = container.querySelectorAll('a[href="/terms-of-service"]');
      const privacyLinks = container.querySelectorAll('a[href="/privacy-policy"]');
      expect(termsLinks.length).toBeGreaterThan(0);
      expect(privacyLinks.length).toBeGreaterThan(0);
    });

    it('LegalHeader print button triggers window.print()', async () => {
      window.print = vi.fn();
      await renderComponent(
        <MemoryRouter initialEntries={['/terms-of-service']}>
          <LegalHeader activeDoc="terms" />
        </MemoryRouter>
      );

      const printBtn = container.querySelector('button[title="Print or save as PDF"]');
      expect(printBtn).not.toBeNull();
      printBtn.click();
      expect(window.print).toHaveBeenCalledTimes(1);
    });

    it('LegalFooter renders copyright, support email, and cross links', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/terms-of-service']}>
          <LegalFooter />
        </MemoryRouter>
      );

      expect(container.textContent).toContain('Taxzilla Accounts Solutions');
      expect(container.querySelector('a[href="mailto:info@taxzilla.in"]')).not.toBeNull();
      expect(container.querySelector('a[href="/terms-of-service"]')).not.toBeNull();
      expect(container.querySelector('a[href="/privacy-policy"]')).not.toBeNull();
    });
  });

  describe('4. Independent URL Routing & Aliases', () => {
    it('routes /terms-of-service and /terms alias cleanly without authentication', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/terms']}>
          <Routes>
            <Route path="/terms-of-service" element={<TermsOfServiceView />} />
            <Route path="/terms" element={<Navigate to="/terms-of-service" replace />} />
          </Routes>
        </MemoryRouter>
      );

      expect(container.querySelector('#introduction')).not.toBeNull();
      expect(container.textContent).toContain('Terms of Service');
    });

    it('routes /privacy-policy and /privacy alias cleanly without authentication', async () => {
      await renderComponent(
        <MemoryRouter initialEntries={['/privacy']}>
          <Routes>
            <Route path="/privacy-policy" element={<PrivacyPolicyView />} />
            <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
          </Routes>
        </MemoryRouter>
      );

      expect(container.querySelector('#introduction')).not.toBeNull();
      expect(container.textContent).toContain('Privacy Policy');
    });
  });
});
