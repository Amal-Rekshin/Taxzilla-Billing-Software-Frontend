import { axiosClient } from '../../../services/axiosClient';

function buildRangeParams({ range = 'THIS_MONTH', from, to, ...extra } = {}) {
  const params = new URLSearchParams();
  const effectiveRange = range || 'THIS_MONTH';
  if (effectiveRange) params.set('range', effectiveRange);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  Object.entries(extra).forEach(([k, v]) => {
    if (v !== undefined && v !== null) params.set(k, String(v));
  });
  return params.toString();
}

export const dashboardApi = {
  getSummary: async (query = {}) => {
    const res = await axiosClient.get(`/api/dashboard/summary?${buildRangeParams(query)}`);
    return res.data;
  },

  getOverdueInvoices: async (limit = 10) => {
    const res = await axiosClient.get(`/api/dashboard/overdue-invoices?limit=${limit}`);
    return res.data;
  },

  getLowStock: async (limit = 10) => {
    const res = await axiosClient.get(`/api/dashboard/low-stock?limit=${limit}`);
    return res.data;
  },

  getRecentTransactions: async (limit = 10) => {
    const res = await axiosClient.get(`/api/dashboard/recent-transactions?limit=${limit}`);
    return res.data;
  },

  getDayBook: async (date) => {
    const url = date ? `/api/dashboard/day-book?date=${date}` : '/api/dashboard/day-book';
    const res = await axiosClient.get(url);
    return res.data;
  },

  getBillsToPay: async (days = 7) => {
    const res = await axiosClient.get(`/api/dashboard/bills-to-pay?days=${days}`);
    return res.data;
  },

  getGstDueDates: async () => {
    const res = await axiosClient.get('/api/dashboard/gst-due-dates');
    return res.data;
  },

  getSalesPurchaseTrend: async (query = {}) => {
    const res = await axiosClient.get(`/api/dashboard/charts/sales-purchase-trend?${buildRangeParams(query)}`);
    return res.data;
  },

  getTopItems: async (query = {}) => {
    const res = await axiosClient.get(`/api/dashboard/charts/top-items?${buildRangeParams(query)}`);
    return res.data;
  },

  getTopCustomers: async (query = {}) => {
    const res = await axiosClient.get(`/api/dashboard/charts/top-customers?${buildRangeParams(query)}`);
    return res.data;
  },

  getPaymentModes: async (query = {}) => {
    const res = await axiosClient.get(`/api/dashboard/charts/payment-modes?${buildRangeParams(query)}`);
    return res.data;
  },

  getCategorySales: async (query = {}) => {
    const res = await axiosClient.get(`/api/dashboard/charts/category-sales?${buildRangeParams(query)}`);
    return res.data;
  },

  getPreferences: async () => {
    const res = await axiosClient.get('/api/dashboard/preferences');
    return res.data;
  },

  updatePreferences: async ({ defaultRange, hiddenWidgets } = {}, options = {}) => {
    const res = await axiosClient.put(
      '/api/dashboard/preferences',
      {
        defaultRange,
        hiddenWidgets,
      },
      {
        signal: options.signal,
      }
    );
    return res.data;
  },

  search: async (q) => {
    if (!q || q.trim().length < 2) {
      return { parties: [], items: [], invoices: [] };
    }
    const res = await axiosClient.get(`/api/dashboard/search?q=${encodeURIComponent(q.trim())}`);
    return res.data;
  },

  // Phase 3: Onboarding, Reminders, Announcements, Plan
  getOnboarding: async () => {
    const res = await axiosClient.get('/api/dashboard/onboarding');
    return res.data;
  },

  dismissOnboarding: async () => {
    const res = await axiosClient.post('/api/dashboard/onboarding/dismiss');
    return res.data;
  },

  getReminderTemplate: async () => {
    const res = await axiosClient.get('/api/dashboard/reminders/template');
    return res.data;
  },

  updateReminderTemplate: async ({ template }) => {
    const res = await axiosClient.put('/api/dashboard/reminders/template', { template });
    return res.data;
  },

  sendReminder: async ({ invoiceId, confirmDuplicate = false, customMessage = '' } = {}) => {
    const res = await axiosClient.post('/api/dashboard/reminders', {
      invoiceId,
      confirmDuplicate,
      customMessage,
    });
    return res.data;
  },

  getAnnouncements: async () => {
    const res = await axiosClient.get('/api/dashboard/announcements');
    return res.data;
  },

  dismissAnnouncement: async (id) => {
    const res = await axiosClient.post(`/api/dashboard/announcements/${id}/read`);
    return res.data;
  },

  getPlanStatus: async () => {
    const res = await axiosClient.get('/api/dashboard/plan-status');
    return res.data;
  },
};
