/**
 * notificationsStorage.js
 * Centralized notification management and persistence for Taxzilla.
 * Stores notifications, read state, dismissals, and dispatches change events.
 */

const STORAGE_KEY = 'taxzilla_notifications_v1';
const EVENT_NAME = 'taxzilla_notifications_updated';

const DEFAULT_NOTIFICATIONS = [];

let inMemoryNotifications = null;

export const notificationsStorage = {
  EVENT_NAME,

  getAll() {
    if (inMemoryNotifications !== null) {
      return inMemoryNotifications;
    }
    try {
      const stored = sessionStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          inMemoryNotifications = parsed;
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    inMemoryNotifications = DEFAULT_NOTIFICATIONS;
    return DEFAULT_NOTIFICATIONS;
  },

  saveAll(notifications) {
    inMemoryNotifications = notifications;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
    } catch (e) {
      console.error('Failed to save notifications', e);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: notifications }));
    }
  },

  getUnreadCount() {
    const list = this.getAll();
    return list.filter((item) => !item.isRead).length;
  },

  markAsRead(id) {
    const list = this.getAll().map((item) => (String(item.id) === String(id) ? { ...item, isRead: true } : item));
    this.saveAll(list);
  },

  markAllAsRead() {
    const list = this.getAll().map((item) => ({ ...item, isRead: true }));
    this.saveAll(list);
  },

  dismiss(id) {
    const list = this.getAll().filter((item) => String(item.id) !== String(id));
    this.saveAll(list);
  },

  clearAll() {
    this.saveAll([]);
  },

  resetDefaults() {
    this.saveAll(DEFAULT_NOTIFICATIONS);
    return DEFAULT_NOTIFICATIONS;
  }
};
